// Черга водія на об'єкт. Кому дістанеться порт, вирішує processWaitlist у src/waitlist.ts
import { Router } from 'express'
import { addMinutes, clock } from '../clock.js'
import { SLOT_MINUTES } from '../config.js'
import { insert, lock, one, query, transaction, update, type Tx } from '../db.js'
import { AppError, membersOnly, notFound } from '../errors.js'
import {
  findProperty,
  hasAccess,
  loadProperties,
  loadStations,
  stationMap,
  type WaitlistEntry,
} from '../models.js'
import { BLOCKS_SLOT, log } from '../rules.js'
import { idParam, parse, waitlistBody } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { placeView, propertyBrief } from '../views.js'
import { freePorts } from '../waitlist.js'

export const waitlistRoutes = Router()
waitlistRoutes.use(auth('driver'))

// Активні записи водія: чекає або вже отримав пропозицію
async function myEntries(tx: Tx, user: number) {
  const entries = await query<WaitlistEntry & { position: number }>(
    tx,
    `SELECT w.*, (
       SELECT COUNT(*) FROM waitlist AS other
       WHERE other.property_id = w.property_id AND other.start_time = w.start_time
         AND other.status IN ('waiting', 'offered') AND other.id <= w.id
     ) AS position
     FROM waitlist AS w
     WHERE w.user_id = @user AND (w.status = 'waiting' OR (w.status = 'offered' AND w.offer_expires_at > @now))
     ORDER BY w.start_time`,
    { user, now: clock.now() },
  )
  const properties = new Map((await loadProperties(tx)).map((property) => [property.id, property]))
  const stations = await stationMap(tx, entries.map((entry) => entry.station_id))
  return entries.map((entry) => {
    const station = stations.get(entry.station_id ?? 0)
    return {
      id: entry.id,
      property: propertyBrief(properties.get(entry.property_id)!),
      start: entry.start_time,
      end: addMinutes(entry.start_time, SLOT_MINUTES),
      connectorType: entry.connector_type,
      status: entry.status,
      position: entry.position,
      // Порт, який тримаємо для водія, і до якого часу
      offer: station
        ? { ...placeView(station, entry.connector_number!), expiresAt: entry.offer_expires_at }
        : null,
    }
  })
}

waitlistRoutes.get('/my', async (_req, res) => {
  res.json(await myEntries(null, currentUser(res).id))
})

waitlistRoutes.post('/', async (req, res) => {
  const user = currentUser(res).id
  const { propertyId, start, connectorType } = parse(waitlistBody, req.body)
  const entries = await transaction(async (tx) => {
    await lock(tx, 'users', user) // подвійне натискання не додасть двох записів
    const property = await findProperty(tx, propertyId)
    if (!property) throw notFound()
    if (!(await hasAccess(tx, property, user))) throw membersOnly()
    const now = clock.now()
    const values = { user, now, start, end: addMinutes(start, SLOT_MINUTES) }

    const waiting = await one(
      tx,
      `SELECT id FROM waitlist WHERE user_id = @user AND start_time = @start AND status IN ('waiting', 'offered')`,
      { user, start },
    )
    if (waiting) throw new AppError(409, 'alreadyQueued', 'Ви вже в черзі на цей час')
    const own = await one(
      tx,
      `SELECT TOP 1 b.id FROM bookings AS b
       WHERE b.user_id = @user AND ${BLOCKS_SLOT} AND b.start_time < @end AND b.end_time > @start`,
      values,
    )
    if (own) throw new AppError(409, 'timeOverlap', 'На цей час у вас уже є бронювання')

    const stations = await loadStations(tx, 's.property_id = @propertyId', { propertyId })
    const ports = await freePorts(tx, stations, { start_time: start, connector_type: connectorType }, now, user)
    if (!ports.exists) throw new AppError(409, 'slotTaken', 'На цей час об’єкт не працює')
    // Черга потрібна, лише коли вільних портів немає
    if (ports.free.length) throw new AppError(409, 'portsFree', 'Є вільний порт, чекати не потрібно')

    await insert(tx, 'waitlist', {
      property_id: propertyId,
      user_id: user,
      start_time: start,
      connector_type: connectorType,
      created_at: now,
    })
    await log(tx, 'waitlist_joined', { user_id: user })
    return myEntries(tx, user)
  })
  res.status(201).json(entries)
})

// Вийти з черги. Якщо порт уже запропонували, його отримає наступний
waitlistRoutes.delete('/:id', async (req, res) => {
  const user = currentUser(res).id
  const { id } = parse(idParam, req.params)
  const entries = await transaction(async (tx) => {
    const entry = await lock<WaitlistEntry>(tx, 'waitlist', id)
    if (!entry || entry.user_id !== user) throw notFound()
    if (entry.status === 'waiting' || entry.status === 'offered') {
      await update(tx, 'waitlist', id, { status: 'cancelled' })
    }
    return myEntries(tx, user)
  })
  res.json(entries)
})
