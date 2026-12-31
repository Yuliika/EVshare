// Міста станцій і числа для головної сторінки
import { expect, test } from 'vitest'
import { CENTERS, CITIES, nearestCity } from '../src/cities.js'
import { update } from '../src/db.js'
import { data, guest, login, startCharging } from './helpers.js'

const NEW_STATION = {
  name: 'Нова',
  address: 'вул. Нова, 1',
  lat: 50.45,
  lng: 30.52,
  pricePerKwh: 15,
  schedule: { days: [1, 2], open: '08:00', close: '20:00' },
  connectors: [{ type: 'CCS2', powerKw: 60 }],
}

test.each(CITIES)('центр міста %s найближчий сам до себе', (city) => {
  expect(nearestCity(...CENTERS[city])).toBe(city)
})

test('фільтр за містом', async () => {
  await update(null, 'charging_stations', data.station2, { city: 'kyiv' })
  const pick = async (query: string, field: string) =>
    (await guest.get(`/api/stations${query}`)).body.map((item: Record<string, unknown>) => item[field])
  expect(await pick('', 'city')).toEqual(['lviv', 'kyiv'])
  expect(await pick('?city=kyiv', 'id')).toEqual([data.station2])
  expect(await pick('?city=odesa', 'id')).toEqual([])
  expect((await guest.get('/api/stations?city=atlantis')).status).toBe(422)
})

test('нова станція отримує місто', async () => {
  const owner = await login('owner')
  const create = (part = {}) => owner.post('/api/owner/stations', { ...NEW_STATION, ...part })
  // Місто не вказали: беремо найближче до точки на мапі
  expect((await create()).body.city).toBe('kyiv')
  expect((await create({ city: 'odesa' })).body.city).toBe('odesa')
  expect((await create({ city: 'atlantis' })).status).toBe(422)
})

test('лічильники для головної', async () => {
  const stats = async () => (await guest.get('/api/stations/stats')).body
  expect(await stats()).toEqual({ stations: 2, cities: 1, sessions: 0 })
  const { driver, session } = await startCharging()
  // Зарядка ще триває, тому до лічильника не потрапляє
  expect((await stats()).sessions).toBe(0)
  await driver.post(`/api/sessions/${session.id}/stop`)
  expect((await stats()).sessions).toBe(1)
})
