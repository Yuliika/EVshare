// Бронювання: перетини, правило 5 хвилин, неявка
import { expect, test } from 'vitest'
import { clock } from '../src/clock.js'
import { markNoShows, releaseExpiredHolds } from '../src/rules.js'
import {
  book,
  bookAndConfirm,
  bookingStatus,
  breakConnector,
  confirm,
  data,
  forward,
  guest,
  login,
} from './helpers.js'

async function slotIsFree(start: string) {
  const slots = await guest.get(`/api/stations/${data.station}/slots?connectorId=1&date=2027-03-10`)
  return slots.body.find((slot: { start: string }) => slot.start === start).free
}

test('водій бронює слот і підтверджує', async () => {
  const driver = await login('driver')
  const created = await book(driver)
  expect(created.status).toBe(201)
  expect(created.body).toMatchObject({
    status: 'pending',
    expiresAt: '2027-03-10T10:05:00.000Z',
    pricePerKwh: 15.5,
  })
  expect((await confirm(driver, created.body.id)).body.status).toBe('confirmed')
  const mine = await driver.get('/api/bookings/my')
  expect(mine.body.map((item: { id: number }) => item.id)).toEqual([created.body.id])
})

test.each([false, true])('зайнятий слот забронювати не можна (підтверджено: %s)', async (confirmed) => {
  const driver = await login('driver')
  if (confirmed) await bookAndConfirm(driver)
  else await book(driver)
  const response = await book(await login('driver2'))
  expect(response.status).toBe(409)
  expect(response.body.code).toBe('slotTaken')
})

test('інший конектор і наступний слот вільні', async () => {
  await book(await login('driver'))
  const other = await login('driver2')
  expect((await book(other, 60, { connector: 2 })).status).toBe(201)
  expect((await book(other, 90)).status).toBe(201)
})

test('водій не може бути у двох місцях водночас', async () => {
  const driver = await login('driver')
  await bookAndConfirm(driver)
  const response = await book(driver, 60, { station: data.station2 })
  expect(response.status).toBe(409)
  expect(response.body.code).toBe('timeOverlap')
})

test.each([-60, 45, 60 * 24 * 30])('минулий, нерівний або далекий час відхиляємо: %s хв', async (minutes) => {
  expect((await book(await login('driver'), minutes)).status).toBe(409)
})

test('нове утримання замінює попереднє', async () => {
  const driver = await login('driver')
  const first = (await book(driver)).body
  expect((await book(driver, 120)).status).toBe(201)
  expect(await bookingStatus(first.id)).toBe('cancelled')
})

test('скасування звільняє слот', async () => {
  const driver = await login('driver')
  const booking = await bookAndConfirm(driver)
  const cancelled = await driver.post(`/api/bookings/${booking.id}/cancel`)
  expect(cancelled.body.status).toBe('cancelled')
  expect((await book(await login('driver2'))).status).toBe(201)
})

test('чуже бронювання приховано', async () => {
  const booking = (await book(await login('driver'))).body
  const stranger = await login('driver2')
  expect((await stranger.get(`/api/bookings/${booking.id}`)).status).toBe(404)
  expect((await confirm(stranger, booking.id)).status).toBe(404)
  expect((await stranger.post(`/api/bookings/${booking.id}/cancel`)).status).toBe(404)
})

test('несправний конектор забронювати не можна', async () => {
  await breakConnector()
  expect((await book(await login('driver'))).body.code).toBe('slotTaken')
})

// ---------- Правило 5 хвилин ----------

test('слот тримається рівно 5 хвилин', async () => {
  const booking = (await book(await login('driver'))).body
  forward({ minutes: 4, seconds: 59 })
  expect(await releaseExpiredHolds(clock.now())).toBe(0)
  expect(await slotIsFree(booking.start)).toBe(false)
})

test('через 5 хвилин планувальник звільняє слот', async () => {
  const booking = (await book(await login('driver'))).body
  forward({ minutes: 5 })
  expect(await releaseExpiredHolds(clock.now())).toBe(1)
  expect(await bookingStatus(booking.id)).toBe('cancelled')
  expect(await slotIsFree(booking.start)).toBe(true)
  expect((await book(await login('driver2'))).status).toBe(201)
})

test('прострочене не підтвердити, навіть якщо планувальник ще не спрацював', async () => {
  const driver = await login('driver')
  const booking = (await book(driver)).body
  forward({ minutes: 5 })
  const response = await confirm(driver, booking.id)
  expect(response.status).toBe(409)
  expect(response.body.code).toBe('holdExpired')
  // І слот уже може взяти інший водій
  expect((await book(await login('driver2'))).status).toBe(201)
})

test('підтверджене бронювання планувальник не чіпає', async () => {
  const booking = await bookAndConfirm(await login('driver'))
  forward({ minutes: 6 })
  expect(await releaseExpiredHolds(clock.now())).toBe(0)
  expect(await bookingStatus(booking.id)).toBe('confirmed')
})

// ---------- Неявка ----------

test('неявка настає через 15 хвилин від початку слота', async () => {
  const driver = await login('driver')
  const booking = await bookAndConfirm(driver) // слот починається через годину
  forward({ minutes: 60 + 14, seconds: 59 })
  expect(await markNoShows(clock.now())).toBe(0)
  forward({ seconds: 1 })
  // Почати вже не можна, навіть якщо планувальник ще не спрацював
  const late = await driver.post('/api/sessions', { bookingId: booking.id })
  expect(late.body.code).toBe('bookingInactive')
  expect(await markNoShows(clock.now())).toBe(1)
  expect(await bookingStatus(booking.id)).toBe('no_show')
})

test('якщо зарядку почали, це не неявка', async () => {
  const driver = await login('driver')
  const booking = await bookAndConfirm(driver)
  forward({ minutes: 60 })
  expect((await driver.post('/api/sessions', { bookingId: booking.id })).status).toBe(201)
  forward({ minutes: 20 })
  expect(await markNoShows(clock.now())).toBe(0)
})
