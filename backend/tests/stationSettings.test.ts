// Налаштування станції власником: тарифи, графік, доступ, ручне підтвердження, сповіщення
import { expect, test } from 'vitest'
import { recordActiveSessions } from '../src/charging.js'
import { clock } from '../src/clock.js'
import { update } from '../src/db.js'
import { releaseExpiredHolds } from '../src/rules.js'
import {
  addUser,
  book,
  bookAndConfirm,
  breakConnector,
  changeStation,
  confirm,
  data,
  forward,
  guest,
  login,
  newCodes,
  startCharging,
} from './helpers.js'

// ---------- Графік і тарифи ----------

test('кожен день має власні години', async () => {
  const hours = [
    { day: 3, open: '08:00', close: '10:00' }, // 10 березня 2027 — середа
    { day: 6, open: '10:00', close: '24:00' },
  ]
  expect((await changeStation({ hours })).body.hours).toEqual(hours)
  const path = `/api/stations/${data.station}`
  expect((await guest.get(path)).body.hours).toEqual(hours)

  const slotCount = async (day: string) =>
    (await guest.get(`${path}/slots?connectorId=1&date=${day}`)).body.length
  expect(await slotCount('2027-03-17')).toBe(4) // наступна середа: 2 години
  expect(await slotCount('2027-03-13')).toBe(28) // субота: 14 годин
  expect(await slotCount('2027-03-14')).toBe(0) // неділя: зачинено
})

test.each([
  [[{ day: 1, open: '18:00', close: '09:00' }]],
  [[{ day: 1, open: '08:00', close: '09:00' }, { day: 1, open: '10:00', close: '11:00' }]],
  [[]],
])('неправильний графік відхиляємо: %j', async (hours) => {
  expect((await changeStation({ hours })).status).toBe(422)
})

test('чужий власник не може змінити налаштування', async () => {
  const settings = (await changeStation({})).body
  await addUser('stranger', 'owner')
  const response = await (await login('stranger')).put(`/api/owner/stations/${data.station}/settings`, settings)
  expect(response.status).toBe(404)
})

test('плата за сесію і простій', async () => {
  await changeStation({ sessionFee: 20, idleFee: 2 })
  const { driver, session } = await startCharging()
  // Новий тариф не торкається того, що вже заброньовано
  await changeStation({ sessionFee: 500, idleFee: 50 })
  const read = async () => (await driver.get(`/api/sessions/${session.id}`)).body

  forward({ seconds: 10 })
  expect((await read()).cost).toBe(155 + 20)

  // Батарея повна, але авто не від'єднали: зарядка триває, а простій рахується
  while ((await read()).percent < 100) forward({ seconds: 1 })
  const full = await read()
  forward({ seconds: 10 })
  expect((await read()).idleCost).toBe(0) // перші 10 хвилин безкоштовні
  forward({ seconds: 5 })
  await recordActiveSessions(clock.now())
  const idle = await read()
  expect(idle).toMatchObject({ active: true, idleMinutes: 15, idleCost: 10 })
  expect(idle.cost).toBeCloseTo(full.cost + 10, 2)

  // За годину простою зарядка завершується сама
  forward({ minutes: 5 })
  await recordActiveSessions(clock.now())
  expect(await read()).toMatchObject({ active: false, idleCost: 100 })
})

test('власник обмежує потужність', async () => {
  await changeStation({ powerLimitKw: 30 })
  const { connectors } = (await guest.get(`/api/stations/${data.station}`)).body
  expect(connectors.map((item: { powerKw: number }) => item.powerKw)).toEqual([30, 22])
  const { driver, session } = await startCharging()
  forward({ seconds: 10 })
  expect((await driver.get(`/api/sessions/${session.id}`)).body).toMatchObject({ powerKw: 30, energyKwh: 5 })
})

test('авто обмежує потужність', async () => {
  await (await login('driver')).put('/api/account/settings', { maxPowerKw: 12 })
  const { driver, session } = await startCharging()
  forward({ seconds: 10 })
  expect((await driver.get(`/api/sessions/${session.id}`)).body.powerKw).toBe(12)
})

test('зручності', async () => {
  await changeStation({ hasParking: true, isGuarded: true })
  const { amenities } = (await guest.get(`/api/stations/${data.station}`)).body
  expect(amenities).toEqual({ parking: true, gated: false, guarded: true, alwaysOpen: true })
})

// ---------- Доступ ----------

test('код шлагбаума видно лише після підтвердженого бронювання', async () => {
  await changeStation({ gateCode: 'СЕКРЕТ-7', accessInstructions: 'Заїзд з двору' })
  const driver = await login('driver')
  const booking = (await book(driver)).body
  expect(booking.access).toBeNull()
  const confirmed = await confirm(driver, booking.id)
  expect(confirmed.body.access).toEqual({ instructions: 'Заїзд з двору', gateCode: 'СЕКРЕТ-7' })

  const others = [
    await guest.get('/api/stations'),
    await guest.get(`/api/stations/${data.station}`),
    await (await login('admin')).get('/api/admin/stations'),
    await (await login('driver2')).get('/api/bookings/my'),
  ]
  for (const response of others) {
    expect(response.status).toBe(200)
    expect(response.text).not.toContain('СЕКРЕТ-7')
  }
  await driver.post(`/api/bookings/${booking.id}/cancel`)
  expect((await driver.get('/api/bookings/my')).text).not.toContain('СЕКРЕТ-7')
})

// ---------- Ручне підтвердження ----------

// Водій підтвердив бронювання на станції з ручним режимом
async function requestBooking() {
  await changeStation({ bookingMode: 'manual', gateCode: '1234' })
  const driver = await login('driver')
  return { driver, booking: await bookAndConfirm(driver), owner: await login('owner') }
}

test('власник погоджується', async () => {
  const { driver, booking, owner } = await requestBooking()
  expect(booking).toMatchObject({ status: 'requested', access: null })
  // Слот чекає разом із водієм
  expect((await book(await login('driver2'))).body.code).toBe('slotTaken')
  expect(await newCodes(owner)).toEqual(['newRequest'])

  expect((await owner.get('/api/owner/requests')).body).toMatchObject([{ id: booking.id, driverName: 'driver' }])
  const approve = `/api/owner/requests/${booking.id}/approve`
  expect((await driver.post(approve)).status).toBe(403)
  expect((await owner.post(approve)).body).toEqual([])
  expect((await owner.post(approve)).body.code).toBe('bookingInactive')
  const mine = (await driver.get(`/api/bookings/${booking.id}`)).body
  expect(mine).toMatchObject({ status: 'confirmed', access: { gateCode: '1234' } })
  expect(await newCodes(driver)).toEqual(['requestApproved'])
})

test('власник відмовляє', async () => {
  const { driver, booking, owner } = await requestBooking()
  await owner.post(`/api/owner/requests/${booking.id}/reject`)
  expect((await driver.get(`/api/bookings/${booking.id}`)).body.status).toBe('cancelled')
  expect(await newCodes(driver)).toEqual(['requestRejected'])
  expect((await book(await login('driver2'))).status).toBe(201)
})

test('запит без відповіді згорає за 30 хвилин', async () => {
  const { driver, booking, owner } = await requestBooking()
  forward({ minutes: 29 })
  expect(await releaseExpiredHolds(clock.now())).toBe(0)
  forward({ minutes: 1 })
  expect((await owner.post(`/api/owner/requests/${booking.id}/approve`)).body.code).toBe('bookingInactive')
  expect(await releaseExpiredHolds(clock.now())).toBe(1)
  expect(await newCodes(driver)).toEqual(['requestRejected'])
})

// ---------- Сповіщення ----------

test('сповіщення про зарядку приходять по одному разу', async () => {
  const owner = await login('owner')
  const { driver } = await startCharging()
  expect(await newCodes(owner)).toEqual(['newRequest', 'carConnected'])
  for (let i = 0; i < 80; i++) {
    forward({ seconds: 1 })
    await recordActiveSessions(clock.now())
  }
  expect(await newCodes(driver)).toEqual(['charge80', 'charge100'])
  expect(await newCodes(driver)).toEqual([]) // ті самі вдруге не показуємо
  expect(await newCodes(owner)).toEqual(['chargingFinished', 'fundsCredited'])
  const [last] = (await owner.get('/api/account/notifications')).body
  expect(last.code).toBe('fundsCredited')
  expect(last.amount).toBeGreaterThan(0)
})

test('за 10 хвилин до кінця слота попереджаємо', async () => {
  await changeStation({ idleFee: 1 })
  const { driver, session } = await startCharging()
  expect(await newCodes(driver)).not.toContain('tenMinutes')
  forward({ minutes: 20 })
  // За цей час авто вже зарядилося, тож повертаємо зарядку на початок
  await update(null, 'charging_sessions', session.id, { started_at: clock.now() })
  await recordActiveSessions(clock.now())
  expect(await newCodes(driver)).toEqual(['tenMinutes'])
})

test('аварія перериває зарядку', async () => {
  const { driver, session } = await startCharging()
  await breakConnector()
  forward({ seconds: 5 })
  await recordActiveSessions(clock.now())
  expect((await driver.get(`/api/sessions/${session.id}`)).body.active).toBe(false)
  expect(await newCodes(driver)).toEqual(['interrupted'])
})

test('вимкнені сповіщення та SMS', async () => {
  const owner = await login('owner')
  const setChannels = (muted: string[]) =>
    owner.put('/api/account/settings', { notifications: { push: false, sms: true, muted } })
  await setChannels([])
  const driver = await login('driver')
  await bookAndConfirm(driver)
  expect(await newCodes(owner)).toEqual([]) // телефон не підтверджено, тож SMS не надсилаємо

  await owner.put('/api/auth/me', { name: 'o', batteryKwh: 60, phone: '+380671234567' })
  const { code } = (await owner.post('/api/account/phone/code')).body
  await owner.post('/api/account/phone/verify', { code })
  await bookAndConfirm(driver, 120)
  const news = (await owner.post('/api/account/notifications/new')).body
  expect(news).toMatchObject([{ code: 'newRequest', channels: ['sms'] }])

  await setChannels(['newRequest'])
  await bookAndConfirm(driver, 180)
  expect(await newCodes(owner)).toEqual([])
})
