// Плата за простій: пільговий час, розрахунок, гроші, сповіщення, ручне звільнення місця
import { expect, test } from 'vitest'
import { idleFee, recordActiveSessions } from '../src/charging.js'
import { clock } from '../src/clock.js'
import { query } from '../src/db.js'
import { addUser, changeStation, data, forward, guest, login, newCodes, startCharging, value, type Client } from './helpers.js'

// Минають хвилини зарядки: у тестах 1 секунда дорівнює 1 хвилині. Планувальник працює щохвилини
async function pass(minutes: number) {
  for (let i = 0; i < minutes; i++) {
    forward({ seconds: 1 })
    await recordActiveSessions(clock.now())
  }
}

// Авто зарядилося щойно, водій його не забрав
async function fullCar(tariff: object = {}) {
  await changeStation({ idleFee: 2, ...tariff })
  const started = await startCharging()
  // Батарея вже на 79%, щоб не чекати всю зарядку
  await query(null, 'UPDATE charging_sessions SET start_percent = 79 WHERE id = @id', { id: started.session.id })
  const read = async () => (await started.driver.get(`/api/sessions/${started.session.id}`)).body
  while ((await read()).percent < 100) await pass(1)
  return { ...started, read, stop: () => started.driver.post(`/api/sessions/${started.session.id}/stop`) }
}

const codes = async (who: Client) =>
  (await who.get('/api/notifications')).body.items.map((item: { code: string }) => item.code).reverse()

test.each([
  // простій, пільга, ставка → плата
  [0, 10, 2, 0],
  [10, 10, 2, 0], // рівно пільговий час ще безкоштовний
  [11, 10, 2, 2],
  [60, 10, 2, 100],
  [25, 15, 1.5, 15],
  [7, 0, 0.35, 2.45], // без пільгового часу; копійки без похибки
  [500, 10, 0, 0], // простій безкоштовний
])('простій %i хв, пільга %i хв, ставка %f ₴ → %f ₴', (minutes, grace, fee, expected) => {
  expect(idleFee(minutes, grace, fee)).toBe(expected)
})

test('спершу пільговий час власника, потім плата за кожну хвилину', async () => {
  const { read } = await fullCar({ graceMinutes: 20, idleFee: 3 })
  const energyCost = (await read()).cost
  await pass(20)
  expect(await read()).toMatchObject({ stage: 'grace', graceMinutes: 20, idleMinutes: 20, idleCost: 0 })
  await pass(1)
  expect(await read()).toMatchObject({ active: true, stage: 'idle', idleMinutes: 21, idleCost: 3 })
  await pass(4)
  expect((await read()).cost).toBeCloseTo(energyCost + 15, 2)
})

test('новий пільговий час не змінює вже зроблене бронювання', async () => {
  const { read } = await fullCar({ graceMinutes: 20 })
  await changeStation({ graceMinutes: 0 })
  await pass(10)
  expect(await read()).toMatchObject({ graceMinutes: 20, idleCost: 0 })
})

test('водій забрав авто: нарахування зупиняється, а плата йде окремим рядком', async () => {
  const { driver, read, stop } = await fullCar()
  await query(null, `UPDATE users SET balance = 5000 WHERE email = 'driver@evshare.test'`)
  await pass(16)
  const receipt = (await stop()).body
  expect(receipt).toMatchObject({ active: false, stage: 'done', idleMinutes: 16, idleCost: 12, paid: true })
  forward({ minutes: 30 })
  expect(await read()).toEqual(receipt)

  const amount = (type: string) =>
    value('SELECT amount AS value FROM financial_transactions WHERE type = @type', { type }) as Promise<number>
  expect(await amount('idle_fee')).toBe(12)
  expect((await amount('payment')) + 12).toBeCloseTo(receipt.cost, 2)
  expect((await amount('owner_income')) + (await amount('service_fee'))).toBeCloseTo(receipt.cost, 2)
  expect((await driver.get('/api/auth/me')).body.balance).toBeCloseTo(5000 - receipt.cost, 2)
})

test('забрав авто в пільговий час: рядка idle_fee немає', async () => {
  const { stop } = await fullCar()
  await pass(10)
  expect((await stop()).body.idleCost).toBe(0)
  expect(await value(`SELECT COUNT(*) AS value FROM financial_transactions WHERE type = 'idle_fee'`)).toBe(0)
})

test('неоплачений простій можна оплатити потім', async () => {
  const { driver, session, stop } = await fullCar()
  await pass(15)
  expect((await stop()).body.paid).toBe(false) // на балансі нуль
  const status = () => value(`SELECT status AS value FROM financial_transactions WHERE type = 'idle_fee'`)
  expect(await status()).toBe('processing')
  await query(null, `UPDATE users SET balance = 5000 WHERE email = 'driver@evshare.test'`)
  await driver.post(`/api/sessions/${session.id}/pay`)
  expect(await status()).toBe('completed')
})

test('на схемі місце з повним авто зайняте, а не заряджається', async () => {
  const status = async () => (await guest.get(`/api/properties/${data.property}`)).body.stations[0].connectors[0].status
  const { stop } = await fullCar()
  await pass(1)
  expect(await status()).toBe('occupied')
  await stop()
  expect(await status()).toBe('free')
})

// ---------- Сповіщення ----------

test('сповіщення супроводжують увесь шлях водія, кожне по одному разу', async () => {
  const { driver } = await fullCar()
  expect(await codes(driver)).toEqual(['bookingConfirmed', 'chargingStarted', 'charge80', 'charge100'])
  await pass(4)
  expect(await codes(driver)).not.toContain('freeSpot')
  await pass(1) // половина пільгового часу
  expect((await codes(driver)).at(-1)).toBe('freeSpot')
  await pass(5)
  expect(await codes(driver)).not.toContain('idleStarted') // десята хвилина ще безкоштовна
  await pass(10)
  expect((await codes(driver)).slice(4)).toEqual(['freeSpot', 'idleStarted'])

  // Про власні дії водій знає й так: у кутку екрана їх не показуємо, лише у дзвіночку
  expect(await newCodes(driver)).toEqual(['charge80', 'charge100', 'freeSpot', 'idleStarted'])
  const [last] = (await driver.get('/api/notifications')).body.items
  expect(last).toMatchObject({ code: 'idleStarted', amount: 2, read: false })
  expect(last.text).toBe('Почалася плата за простій, за хвилину. ЖК «Тестовий», місце 1. 2.00 ₴')
})

test('вимкнені події не створюють сповіщень', async () => {
  const driver = await login('driver')
  await driver.put('/api/account/settings', {
    notifications: { push: true, sms: false, muted: ['charge80', 'freeSpot', 'idleStarted'] },
  })
  await fullCar()
  await pass(15)
  expect(await codes(driver)).toEqual(['bookingConfirmed', 'chargingStarted', 'charge100'])
})

test('прочитані сповіщення й лічильник', async () => {
  const { driver } = await fullCar()
  const list = async () => (await driver.get('/api/notifications')).body
  const { unread, items } = await list()
  expect(unread).toBe(4)

  const path = `/api/notifications/${items[0].id}/read`
  expect((await (await login('driver2')).patch(path)).status).toBe(404) // чуже
  expect((await guest.patch(path)).status).toBe(401)
  expect((await driver.patch(path)).body).toMatchObject({ id: items[0].id, read: true })
  expect((await list()).unread).toBe(3)
  await driver.patch('/api/notifications/read-all')
  expect((await list()).unread).toBe(0)
})

// ---------- Власник ----------

test('власник звільняє місце, коли авто вже зарядилося', async () => {
  await changeStation({ idleFee: 2 })
  const { driver, session } = await startCharging()
  const owner = await login('owner')
  const path = `/api/owner/properties/stations/${data.station}/release`
  const release = (who: Client) => who.post(path, { connectorId: 1 })
  expect((await release(owner)).body.code).toBe('stillCharging')

  forward({ seconds: 90 })
  await recordActiveSessions(clock.now())
  await addUser('stranger', 'owner')
  expect((await release(await login('stranger'))).status).toBe(404)
  expect((await release(driver)).status).toBe(403)
  const before = (await owner.get('/api/owner/properties')).body[0]
  expect(before.visits).toMatchObject([{ driverName: 'driver', stage: 'idle', stationId: data.station }])

  const after = (await release(owner)).body
  expect(after.visits).toEqual([])
  const receipt = (await driver.get(`/api/sessions/${session.id}`)).body
  expect(receipt.active).toBe(false)
  expect((await codes(driver)).at(-1)).toBe('spotReleased')
  expect(after.report).toMatchObject({
    sessions: 1,
    idleSessions: 1,
    idleMinutes: receipt.idleMinutes,
    idleRevenue: receipt.idleCost,
    revenue: receipt.cost,
  })
  expect((await release(owner)).body.code).toBe('spotEmpty')
})
