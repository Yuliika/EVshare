// Зарядка, гроші, кабінети
import { expect, test } from 'vitest'
import { recordActiveSessions } from '../src/charging.js'
import { clock } from '../src/clock.js'
import { bookAndConfirm, breakConnector, data, forward, guest, login, startCharging, value } from './helpers.js'

const STATION = {
  name: 'Нова станція',
  address: 'вул. Вигадана, 1',
  lat: 49.85,
  lng: 24.01,
  pricePerKwh: 12.5,
  schedule: { days: [1, 2, 3, 4, 5], open: '08:00', close: '24:00' },
  connectors: [{ type: 'CCS2', powerKw: 60 }],
}

test('лічильники ростуть, а зупинка зберігає чек', async () => {
  const { driver, session, booking } = await startCharging()
  const station = await guest.get(`/api/stations/${data.station}`)
  expect(station.body.connectors[0].status).toBe('charging')

  forward({ seconds: 10 }) // 10 хвилин зарядки по 60 кВт
  const live = await driver.get(`/api/sessions/${session.id}`)
  expect(live.body).toMatchObject({ energyKwh: 10, minutes: 10, cost: 155 })

  const receipt = await driver.post(`/api/sessions/${session.id}/stop`)
  expect(receipt.body).toMatchObject({ active: false, cost: 155 })
  // Повторне натискання нічого не змінює й не списує гроші вдруге
  forward({ seconds: 10 })
  expect((await driver.post(`/api/sessions/${session.id}/stop`)).body).toEqual(receipt.body)
  expect((await driver.get(`/api/bookings/${booking.id}`)).body.status).toBe('completed')

  const earnings = await (await login('owner')).get('/api/owner/earnings')
  expect(earnings.body).toMatchObject({ revenue: 155, fee: 15.5, balance: 139.5 }) // комісія 10%
})

test('повна батарея завершує зарядку', async () => {
  const { driver, session } = await startCharging()
  forward({ seconds: 5 })
  await recordActiveSessions(clock.now())
  expect(await value('SELECT COUNT(*) AS value FROM meter_values')).toBe(2)
  forward({ minutes: 10 })
  await recordActiveSessions(clock.now())
  expect((await driver.get(`/api/sessions/${session.id}`)).body).toMatchObject({ active: false, percent: 100 })
  expect(await value('SELECT COUNT(*) AS value FROM financial_transactions')).toBe(3)
})

test('не можна почати зарано або за чужим бронюванням', async () => {
  const driver = await login('driver')
  const { id: bookingId } = await bookAndConfirm(driver)
  expect((await driver.post('/api/sessions', { bookingId })).body.code).toBe('tooEarly')
  expect((await (await login('driver2')).post('/api/sessions', { bookingId })).status).toBe(404)
})

test('виплата забирає весь залишок', async () => {
  const { driver, session } = await startCharging()
  forward({ seconds: 10 })
  await driver.post(`/api/sessions/${session.id}/stop`)
  const owner = await login('owner')
  // Подвійне натискання: гроші виводяться лише раз
  const answers = await Promise.all([owner.post('/api/owner/payouts'), owner.post('/api/owner/payouts')])
  expect(answers.map((answer) => answer.status).sort()).toEqual([201, 409])
  const paid = answers.find((answer) => answer.status === 201)!.body
  expect(paid.balance).toBe(0)
  expect(paid.payouts).toMatchObject([{ status: 'processing', amount: 139.5 }])
  expect((await owner.post('/api/owner/payouts')).body.code).toBe('nothingToPay')
})

test('власник додає станцію й змінює тариф', async () => {
  const owner = await login('owner')
  const created = await owner.post('/api/owner/stations', STATION)
  expect(created.status, created.text).toBe(201)
  expect(created.body.schedule).toEqual(STATION.schedule)

  const path = `/api/owner/stations/${created.body.id}/tariff`
  const tariff = { pricePerKwh: 20, schedule: { days: [6, 0], open: '09:00', close: '18:00' } }
  const updated = await owner.put(path, tariff)
  expect(updated.body.pricePerKwh).toBe(20)
  expect(updated.body.schedule).toEqual({ days: [0, 6], open: '09:00', close: '18:00' })

  const bad = { ...tariff, schedule: { days: [1], open: '18:00', close: '09:00' } }
  expect((await owner.put(path, bad)).body.code).toBe('badSchedule')
})

test('фільтри станцій', async () => {
  const count = async (query: string) => (await guest.get(`/api/stations?${query}`)).body.length
  expect(await count('')).toBe(2)
  expect(await count('connectorType=CHAdeMO')).toBe(0)
  expect(await count('connectorType=Type 2&minPower=50')).toBe(0) // потужний лише CCS2
  expect(await count('minPower=50&maxPrice=16&freeOnly=true')).toBe(2)
  expect(await count('maxPrice=15')).toBe(0)
})

test('адміністратор усуває аварію', async () => {
  await breakConnector()
  const admin = await login('admin')
  const status = async () => (await guest.get(`/api/stations/${data.station}`)).body.connectors[0].status
  const [incident] = (await admin.get('/api/admin/incidents')).body
  expect(await status()).toBe('fault')
  await admin.post(`/api/admin/incidents/${incident.id}/resolve`)
  expect(await status()).toBe('free')
})

test('графіки адміністратора враховують зарядку', async () => {
  const { driver, session } = await startCharging()
  forward({ seconds: 10 })
  await driver.post(`/api/sessions/${session.id}/stop`)
  const stats = (await (await login('admin')).get('/api/admin/stats')).body
  expect(stats.userCount).toBe(4)
  expect(stats.days).toHaveLength(14)
  expect(stats.days.at(-1)).toEqual({ date: '2027-03-10', energyKwh: 10, revenue: 155, sessions: 1 })
})
