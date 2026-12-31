// Гонка: десять водіїв одночасно натискають «Забронювати» на той самий слот
import { expect, test } from 'vitest'
import { query } from '../src/db.js'
import { addUser, book, login, type Client } from './helpers.js'

const DRIVERS = 10
const ROUNDS = 5

test('з десяти водіїв слот отримує лише один', async () => {
  const drivers: Client[] = []
  for (let number = 0; number < DRIVERS; number++) {
    await addUser(`racer${number}`, 'driver')
    drivers.push(await login(`racer${number}`))
  }

  for (let round = 0; round < ROUNDS; round++) {
    const minutes = 60 + 30 * round // щоразу новий слот
    // Promise.all надсилає всі десять запитів одразу, не чекаючи на відповіді
    const responses = await Promise.all(drivers.map((driver) => book(driver, minutes)))
    const statuses = responses.map((response) => response.status).sort()
    expect(statuses).toEqual([201, ...Array(DRIVERS - 1).fill(409)])
    const codes = responses.filter((r) => r.status === 409).map((r) => r.body.code)
    expect(new Set(codes)).toEqual(new Set(['slotTaken']))
  }

  // І в самій базі на кожен слот рівно одне бронювання
  const slots = await query<{ count: number }>(
    null,
    'SELECT start_time, COUNT(*) AS [count] FROM bookings GROUP BY start_time',
  )
  expect(slots.map((slot) => slot.count)).toEqual(Array(ROUNDS).fill(1))
})
