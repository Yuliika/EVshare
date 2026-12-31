// Черга: хто й коли отримує місце
import { beforeEach, expect, test } from 'vitest'
import { clock } from '../src/clock.js'
import { query } from '../src/db.js'
import { releaseExpiredHolds } from '../src/rules.js'
import { processWaitlist } from '../src/waitlist.js'
import { addUser, book, bookAndConfirm, confirm, data, forward, login, newCodes, type Client } from './helpers.js'

const HOUR = '2027-03-10T11:00:00.000Z' // той самий слот, який бронює book(who, 60)
let anna: Client, borys: Client, vira: Client
let taken: { id: number }

const join = (who: Client, part = {}) => who.post('/api/waitlist', { propertyId: data.property, start: HOUR, ...part })
const mine = async (who: Client) => (await who.get('/api/waitlist/my')).body
const tick = () => processWaitlist(clock.now())
const freeUp = () => query(null, `UPDATE bookings SET status = 'cancelled' WHERE id = @id`, { id: taken.id })

// Об'єкт має один порт CCS2 і один Type 2, обидва зайняті о 13:00. Троє чекають
beforeEach(async () => {
  await query(null, `DELETE FROM station_schedules_tariffs WHERE station_id = @id`, { id: data.station2 }) // зачинено
  taken = await bookAndConfirm(await login('driver'))
  const second = (await book(await login('driver2'), 60, { connector: 2 })).body
  await confirm(await login('driver2'), second.id)
  for (const name of ['anna', 'borys', 'vira']) await addUser(name, 'driver')
  ;[anna, borys, vira] = await Promise.all(['anna', 'borys', 'vira'].map(login))
})

test('стати в чергу можна, лише коли все зайнято', async () => {
  const start = '2027-03-10T12:00:00.000Z'
  expect((await join(anna, { start })).body.code).toBe('portsFree')
  expect((await join(anna, { start: '2027-03-10T11:07:00.000Z' })).status).toBe(409) // такого слота немає
  const joined = await join(anna)
  expect(joined.status, joined.text).toBe(201)
  expect(joined.body).toMatchObject([{ status: 'waiting', position: 1, start: HOUR, offer: null }])
  expect((await join(anna)).body.code).toBe('alreadyQueued')
  expect((await join(await login('driver'))).body.code).toBe('timeOverlap') // уже має бронювання на цей час
  expect((await join(await login('owner'))).status).toBe(403)
})

test('місце отримує перший, і забронювати його може лише він', async () => {
  await join(anna)
  forward({ seconds: 1 })
  await join(borys)
  expect((await mine(borys))[0].position).toBe(2)
  expect(await tick()).toBe(0) // вільних портів ще немає

  await freeUp()
  // Планувальник ще не спрацював, але обійти чергу вже не можна
  expect((await book(vira)).body.code).toBe('slotTaken')
  expect(await tick()).toBe(1)
  expect(await newCodes(anna)).toEqual(['queueTurn'])
  expect(await newCodes(borys)).toEqual([])
  expect(await mine(anna)).toMatchObject([
    { status: 'offered', offer: { station: { id: data.station }, connector: { id: 1 }, expiresAt: '2027-03-10T10:10:01.000Z' } },
  ])
  expect((await book(borys)).body.code).toBe('slotTaken')
  expect((await book(anna)).status).toBe(201)
  expect(await mine(anna)).toEqual([])
  expect(await tick()).toBe(0) // порт знову зайнято
})

test('не встиг за 10 хвилин: місце переходить далі', async () => {
  await join(anna)
  forward({ seconds: 1 })
  await join(borys)
  await freeUp()
  await tick()
  forward({ minutes: 9, seconds: 59 })
  expect(await tick()).toBe(0)
  forward({ seconds: 1 })
  expect(await tick()).toBe(1)
  expect(await newCodes(borys)).toEqual(['queueTurn'])
  expect(await mine(anna)).toEqual([])
  expect((await book(anna)).body.code).toBe('slotTaken')
  expect((await book(borys)).status).toBe(201)
})

test('перший вийшов із черги: місце одразу для наступного', async () => {
  await join(anna)
  forward({ seconds: 1 })
  await join(borys)
  await freeUp()
  await tick()
  const [{ id }] = await mine(anna)
  expect((await borys.delete(`/api/waitlist/${id}`)).status).toBe(404) // чужий запис
  expect((await anna.delete(`/api/waitlist/${id}`)).body).toEqual([])
  expect(await tick()).toBe(1)
  expect((await mine(borys))[0].status).toBe('offered')
})

test('тип порту: черга пропускає того, кому він не підходить', async () => {
  await join(anna, { connectorType: 'Type 2' })
  forward({ seconds: 1 })
  await join(borys, { connectorType: 'CCS2' })
  await freeUp() // звільнився CCS2
  expect(await tick()).toBe(1)
  expect((await mine(anna))[0].status).toBe('waiting')
  expect((await mine(borys))[0].status).toBe('offered')
})

test('непідтверджене бронювання згоріло: порт повертається в чергу', async () => {
  await query(null, `UPDATE bookings SET status = 'pending', hold_expires_at = @until WHERE id = @id`, {
    until: new Date(clock.now().getTime() + 5 * 60_000),
    id: taken.id,
  })
  await join(anna)
  forward({ minutes: 5 })
  await releaseExpiredHolds(clock.now())
  expect(await tick()).toBe(1)
})

test('час минув: черга закривається', async () => {
  await join(anna)
  forward({ minutes: 70 })
  await freeUp()
  expect(await tick()).toBe(0)
  expect(await mine(anna)).toEqual([])
})
