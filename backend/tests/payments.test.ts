// Баланс, картки й оплата зарядки
import { beforeEach, expect, test } from 'vitest'
import { query } from '../src/db.js'
import { forward, login, startCharging, value, type Client } from './helpers.js'

let driver: Client
beforeEach(async () => {
  driver = await login('driver')
})

const addCard = (who: Client, brand = 'Visa', last4 = '4242') => who.post('/api/payments/cards', { brand, last4 })
const balance = async () => (await driver.get('/api/auth/me')).body.balance

test('у картки зберігаємо лише останні цифри', async () => {
  const saved = await addCard(driver)
  expect(saved.status).toBe(201)
  expect(saved.body.payment.cards).toEqual([{ id: 1, brand: 'Visa', last4: '4242' }])
  // Повний номер сервер не приймає взагалі
  const full = await addCard(driver, 'Visa', '4242424242424242')
  expect(full.status).toBe(422)
  expect(full.text).not.toContain('42424242')
})

test('видалена картка більше не використовується', async () => {
  await addCard(driver)
  const auto = { autoPay: true, source: '1' }
  expect((await driver.put('/api/payments/auto', auto)).body.payment.source).toBe('1')
  const deleted = await driver.delete('/api/payments/cards/1')
  expect(deleted.body.payment).toEqual({ autoPay: true, source: 'balance', cards: [] })
  expect((await driver.put('/api/payments/auto', auto)).status).toBe(404)
})

test('поповнення балансу', async () => {
  const body = { amount: 250.5, cardId: 1 }
  expect((await driver.post('/api/payments/topup', body)).status).toBe(404)
  await addCard(driver)
  expect((await driver.post('/api/payments/topup', body)).body.balance).toBe(250.5)
  expect(await value(`SELECT amount AS value FROM financial_transactions WHERE type = 'topup'`)).toBe(250.5)
  for (const amount of [0, -5, 10 ** 6]) {
    expect((await driver.post('/api/payments/topup', { ...body, amount })).status).toBe(422)
  }
})

test('одночасні поповнення не губляться', async () => {
  await addCard(driver)
  const topUp = () => driver.post('/api/payments/topup', { amount: 10, cardId: 1 })
  await Promise.all([topUp(), topUp(), topUp(), topUp(), topUp()])
  expect(await balance()).toBe(50)
})

test('після зарядки гроші списуються з балансу', async () => {
  await addCard(driver)
  await driver.post('/api/payments/topup', { amount: 200, cardId: 1 })
  const { session } = await startCharging()
  forward({ seconds: 10 }) // 155 ₴
  const receipt = await driver.post(`/api/sessions/${session.id}/stop`)
  expect(receipt.body).toMatchObject({ paid: true, paymentMethod: 'balance' })
  expect(await balance()).toBe(45)
})

test('бракує грошей: потім можна заплатити карткою', async () => {
  const { session } = await startCharging()
  forward({ seconds: 10 })
  expect((await driver.post(`/api/sessions/${session.id}/stop`)).body.paid).toBe(false)
  const pay = `/api/sessions/${session.id}/pay`
  expect((await driver.post(pay)).body.code).toBe('notEnoughMoney')

  await addCard(driver, 'Mastercard', '1111')
  await driver.put('/api/payments/auto', { autoPay: false, source: '1' })
  for (let i = 0; i < 2; i++) {
    // друге натискання нічого не змінює
    expect((await driver.post(pay)).body).toMatchObject({ paid: true, paymentMethod: 'Mastercard 1111' })
  }
  expect(await value(`SELECT status AS value FROM financial_transactions WHERE type = 'payment'`)).toBe('completed')
})

test('автосписання можна вимкнути', async () => {
  await query(null, `UPDATE users SET balance = 1000 WHERE email = 'driver@evshare.test'`)
  await driver.put('/api/payments/auto', { autoPay: false, source: 'balance' })
  const { session } = await startCharging()
  forward({ seconds: 10 })
  expect((await driver.post(`/api/sessions/${session.id}/stop`)).body.paid).toBe(false)
  expect((await driver.post(`/api/sessions/${session.id}/pay`)).body.paid).toBe(true)
  expect(await balance()).toBe(845)
})

test('гаманець мають лише водії, і платити можна тільки за своє', async () => {
  expect((await addCard(await login('owner'))).status).toBe(403)
  const { session } = await startCharging()
  const pay = `/api/sessions/${session.id}/pay`
  expect((await driver.post(pay)).status).toBe(404) // зарядка ще триває
  expect((await (await login('driver2')).post(pay)).status).toBe(404)
})
