// Зарядка: почати, стежити, зупинити
import { randomInt } from 'node:crypto'
import { Router } from 'express'
import { chargeDriver, finishSession, readNow, round1, saveMeterValue, withBooking } from '../charging.js'
import { addMinutes, clock } from '../clock.js'
import { EARLY_START_MINUTES } from '../config.js'
import { insert, lock, one, query, transaction, update, type Tx } from '../db.js'
import { AppError, bookingInactive, notFound } from '../errors.js'
import {
  connectorOf,
  findBooking,
  findStation,
  findUser,
  powerOf,
  stationMap,
  type Booking,
  type ChargingSession,
  type User,
} from '../models.js'
import { notify } from '../notifications.js'
import { connectorKey, connectorStatuses, log, noShowTime } from '../rules.js'
import { idParam, parse, sessionBody } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { sessionView } from '../views.js'

export const sessionRoutes = Router()
sessionRoutes.use(auth('driver'))

// Зарядка цього водія. Чужа «не існує»
async function findOwn(tx: Tx, id: number, userId: number) {
  const session = await one<ChargingSession>(tx, 'SELECT * FROM charging_sessions WHERE id = @id', { id })
  const full = session && (await withBooking(tx, session))
  if (!full || full.booking.user_id !== userId) throw notFound()
  return full
}

sessionRoutes.post('/', async (req, res) => {
  const { bookingId } = parse(sessionBody, req.body)
  const userId = currentUser(res).id
  const view = await transaction(async (tx) => {
    const found = await findBooking(tx, bookingId)
    if (!found || found.user_id !== userId) throw notFound()
    const user = (await lock<User>(tx, 'users', userId))!
    await lock(tx, 'charging_stations', found.station_id)
    const booking = (await lock<Booking>(tx, 'bookings', bookingId))!
    const station = (await findStation(tx, booking.station_id))!
    const now = clock.now()

    const already = await one(
      tx,
      `SELECT TOP 1 c.id FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id
       WHERE b.user_id = @userId AND c.status = 'active'`,
      { userId },
    )
    if (already) throw new AppError(409, 'alreadyCharging', 'У вас уже триває зарядка')
    if (booking.status !== 'confirmed' || now >= noShowTime(booking)) throw bookingInactive()
    if (now < addMinutes(booking.start_time, -EARLY_START_MINUTES)) {
      throw new AppError(409, 'tooEarly', 'Ще зарано починати зарядку')
    }
    const statuses = await connectorStatuses(tx, [station], now, booking.id)
    if (statuses.get(connectorKey(station.id, booking.connector_number)) !== 'free') {
      throw new AppError(409, 'connectorBusy', 'Конектор зараз недоступний')
    }

    // Потужність обмежують конектор, власник станції та саме авто. Записуємо її в зарядку,
    // щоб зміна налаштувань посеред зарядки не переписала вже пораховане
    const connector = connectorOf(station, booking.connector_number)!
    const id = await insert(tx, 'charging_sessions', {
      booking_id: booking.id,
      status: 'active',
      started_at: now,
      battery_kwh: user.battery_kwh,
      start_percent: randomInt(18, 33), // нібито стільки заряду показало авто (18–32%)
      price_per_kwh: booking.price_per_kwh,
      max_power_kw: round1(Math.min(powerOf(station, connector), user.max_power_kw ?? Infinity)),
      session_fee: booking.session_fee,
    })
    const full = await findOwn(tx, id, userId)
    await saveMeterValue(tx, id, readNow(full, now), now)
    await log(tx, 'charging_started', {
      booking_id: booking.id,
      user_id: userId,
      station_id: station.id,
      connector_number: booking.connector_number,
    })
    await notify(tx, user, 'chargingStarted', booking, { own: true })
    await notify(tx, (await findUser(tx, station.owner_id))!, 'carConnected', booking)
    return sessionView(full, now)
  })
  res.status(201).json(view)
})

sessionRoutes.get('/my', async (_req, res) => {
  const userId = currentUser(res).id
  const now = clock.now()
  const sessions = await query<ChargingSession>(
    null,
    `SELECT c.* FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id
     WHERE b.user_id = @userId ORDER BY c.started_at DESC`,
    { userId },
  )
  const bookings = await query<Booking>(null, 'SELECT * FROM bookings WHERE user_id = @userId', { userId })
  const byId = new Map(bookings.map((booking) => [booking.id, booking]))
  const stations = await stationMap(null, bookings.map((booking) => booking.station_id))
  res.json(
    sessions.map((session) => {
      const booking = byId.get(session.booking_id)!
      return sessionView({ session, booking, station: stations.get(booking.station_id)! }, now)
    }),
  )
})

// Поточний стан зарядки. Сайт запитує його щосекунди
sessionRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  res.json(sessionView(await findOwn(null, id, currentUser(res).id), clock.now()))
})

// Водій від'єднав кабель і забрав авто: зарядка й плата за простій зупиняються
sessionRoutes.post('/:id/stop', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const userId = currentUser(res).id
  const view = await transaction(async (tx) => {
    const user = (await lock<User>(tx, 'users', userId))! // зупинка може списати гроші з балансу
    await lock(tx, 'charging_sessions', id)
    const full = await findOwn(tx, id, userId)
    const now = clock.now()
    // Якщо батарея щойно наповнилася й зарядка завершилася сама, просто показуємо підсумок
    if (full.session.status === 'active') await finishSession(tx, full, user, now)
    return sessionView(await findOwn(tx, id, userId), now)
  })
  res.json(view)
})

// Оплатити зарядку вручну: коли автосписання вимкнене або на балансі бракувало грошей
sessionRoutes.post('/:id/pay', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const userId = currentUser(res).id
  const view = await transaction(async (tx) => {
    const user = (await lock<User>(tx, 'users', userId))!
    const { session } = await findOwn(tx, id, userId)
    if (session.status === 'active') throw notFound()
    // Друге натискання не спише гроші вдруге
    if (!session.paid) {
      const method = await chargeDriver(tx, user, session.total_cost)
      if (!method) throw new AppError(409, 'notEnoughMoney', 'На балансі недостатньо грошей')
      await update(tx, 'charging_sessions', id, { paid: true, payment_method: method })
      await query(
        tx,
        `UPDATE financial_transactions SET status = 'completed' 
         WHERE session_id = @id AND type IN ('payment', 'idle_fee')`,
        { id },
      )
    }
    return sessionView(await findOwn(tx, id, userId), clock.now())
  })
  res.json(view)
})
