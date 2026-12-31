// Об'єкти: перелік, правила доступу, мешканці, тариф, нові місця
import { expect, test } from 'vitest'
import { addUser, book, bookAndConfirm, changeStation, confirm, data, guest, login } from './helpers.js'

const path = () => `/api/owner/properties/${data.property}`
const RULES = {
  name: 'ЖК «Тестовий»',
  type: 'residential',
  address: 'вул. Тестова',
  description: 'Опис',
  accessMode: 'members',
  accessInstructions: 'Рівень −1',
  gateCode: 'ТАЄМНИЦЯ',
}
const SPOT = {
  pricePerKwh: 12,
  idleFee: 2,
  graceMinutes: 15,
  schedule: { days: [0, 1, 2, 3, 4, 5, 6], open: '00:00', close: '24:00' },
  connectors: [{ type: 'CCS2', powerKw: 60 }],
}

test('об’єкт показує свої місця, а код шлагбаума не показує нікому', async () => {
  const owner = await login('owner')
  expect((await owner.put(path(), RULES)).body).toMatchObject({ gateCode: 'ТАЄМНИЦЯ', accessMode: 'members' })
  const [property] = (await guest.get('/api/properties?city=lviv')).body
  expect(property).toMatchObject({ id: data.property, type: 'residential', hasGateCode: true, canBook: null })
  expect(property.stations.map((item: { spotNumber: string }) => item.spotNumber)).toEqual(['1', '2'])
  expect((await guest.get('/api/properties?city=odesa')).body).toEqual([])
  for (const url of ['/api/properties', `/api/properties/${data.property}`, '/api/stations']) {
    expect((await guest.get(url)).text).not.toContain('ТАЄМНИЦЯ')
  }
  expect((await guest.get('/api/properties/999999')).status).toBe(404)
})

test('закритий об’єкт: бронюють лише мешканці', async () => {
  const owner = await login('owner')
  const driver = await login('driver')
  await owner.put(path(), RULES)
  const canBook = async () => (await driver.get(`/api/properties/${data.property}`)).body.canBook

  expect(await canBook()).toBe(false)
  const refused = await book(driver)
  expect(refused.status).toBe(403)
  expect(refused.body.code).toBe('membersOnly')
  const queue = await driver.post('/api/waitlist', { propertyId: data.property, start: '2027-03-10T11:00:00Z' })
  expect(queue.body.code).toBe('membersOnly')

  const added = await owner.post(`${path()}/members`, { email: ' Driver@evshare.test ' })
  expect(added.body.members).toMatchObject([{ name: 'driver' }])
  expect(await canBook()).toBe(true)
  const booking = (await book(driver)).body
  expect(booking.access).toBeNull()
  // Після підтвердження водій бачить правила об'єкта
  expect((await confirm(driver, booking.id)).body.access).toEqual({ instructions: 'Рівень −1', gateCode: 'ТАЄМНИЦЯ' })

  const removed = await owner.delete(`${path()}/members/${added.body.members[0].id}`)
  expect(removed.body.members).toEqual([])
  expect((await book(driver, 120)).body.code).toBe('membersOnly')
})

test('мешканцем може стати лише наявний водій', async () => {
  const owner = await login('owner')
  for (const email of ['nobody@evshare.test', 'admin@evshare.test']) {
    expect((await owner.post(`${path()}/members`, { email })).body.code).toBe('driverNotFound')
  }
})

test('чужий об’єкт змінити не можна', async () => {
  await addUser('stranger', 'owner')
  const stranger = await login('stranger')
  const tariff = { pricePerKwh: 1, sessionFee: 0, idleFee: 0, graceMinutes: 0 }
  const answers = [
    await stranger.put(path(), RULES),
    await stranger.put(`${path()}/tariff`, tariff),
    await stranger.post(`${path()}/members`, { email: 'driver@evshare.test' }),
    await stranger.post('/api/owner/stations', { ...SPOT, propertyId: data.property }),
  ]
  expect(answers.map((answer) => answer.status)).toEqual([404, 404, 404, 404])
  expect((await stranger.get('/api/owner/properties')).body).toEqual([])
  expect((await (await login('driver')).get('/api/owner/properties')).status).toBe(403)
})

test('тариф об’єкта змінює всі місця, але не години й не старі бронювання', async () => {
  await changeStation({ hours: [{ day: 3, open: '08:00', close: '20:00' }] })
  const booking = await bookAndConfirm(await login('driver'))
  const owner = await login('owner')
  const tariff = { pricePerKwh: 21, sessionFee: 5, idleFee: 4, graceMinutes: 25 }
  const { stations } = (await owner.put(`${path()}/tariff`, tariff)).body
  for (const station of stations) expect(station).toMatchObject(tariff)
  expect(stations[0].hours).toEqual([{ day: 3, open: '08:00', close: '20:00' }])
  expect(booking).toMatchObject({ pricePerKwh: 15.5, graceMinutes: 10 })
  expect((await owner.put(`${path()}/tariff`, { ...tariff, graceMinutes: -1 })).status).toBe(422)
})

test('власник створює об’єкт і додає паркомісця', async () => {
  const owner = await login('owner')
  const created = await owner.post('/api/owner/properties', { ...RULES, name: 'БЦ', type: 'business', city: 'kyiv', lat: 50.45, lng: 30.52 })
  expect(created.status, created.text).toBe(201)
  const propertyId = created.body.id
  const add = (part = {}) => owner.post('/api/owner/stations', { ...SPOT, propertyId, ...part })

  expect((await add()).body).toMatchObject({ spotNumber: '1', city: 'kyiv', idleFee: 2, graceMinutes: 15, chargingOnly: true })
  expect((await add({ spotNumber: 'B4', chargingOnly: false })).body).toMatchObject({
    spotNumber: 'B4',
    chargingOnly: false,
    name: { uk: 'БЦ, місце B4' },
  })
  expect((await add({ spotNumber: 'b4' })).body.code).toBe('spotTaken')
  expect((await guest.get(`/api/properties/${propertyId}`)).body.stations).toHaveLength(2)
})

test('слоти об’єкта: скільки портів вільно в кожен проміжок', async () => {
  await bookAndConfirm(await login('driver'))
  const url = `/api/properties/${data.property}/slots?date=2027-03-10`
  const free = async (query = '') =>
    (await guest.get(url + query)).body.find((slot: { start: string }) => slot.start === '2027-03-10T11:00:00.000Z').freePorts
  expect(await free()).toBe(3)
  expect(await free('&connectorType=CCS2')).toBe(1)
})
