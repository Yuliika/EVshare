// Бронювання водія
import { Router } from 'express'
import type sql from 'mssql'
import { addMinutes, clock, toLocal, weekday } from '../clock.js'
import { HOLD_MINUTES, OWNER_ANSWER_MINUTES } from '../config.js'
import { insert, lock, one, query, transaction, update, type Tx } from '../db.js'
import { AppError, bookingInactive, membersOnly, notFound } from '../errors.js'
import {
  connectorOf,
  dayOf,
  findBooking,
  findStation,
  findUser,
  hasAccess,
  stationMap,
  type Booking,
} from '../models.js'
import { notify } from '../notifications.js'
import { BLOCKS_SLOT, buildSlots, log, noShowTime } from '../rules.js'
import { bookingBody, idParam, parse } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { bookingView } from '../views.js'

export const bookingRoutes = Router()
bookingRoutes.use(auth('driver'))

// Номер зарядки цього бронювання, якщо її вже почато
async function sessionId(tx: Tx, booking: number): Promise<number | null> {
  const row = await one<{ id: number }>(tx, 'SELECT id FROM charging_sessions WHERE booking_id = @booking', { booking })
  return row?.id ?? null
}

async function viewById(tx: Tx, id: number) {
  const booking = (await findBooking(tx, id))!
  return bookingView(booking, (await findStation(tx, booking.station_id))!, await sessionId(tx, id))
}

// Замикає бронювання для зміни. Чуже бронювання «не існує»
async function lockOwn(tx: sql.Transaction, id: number, userId: number): Promise<Booking> {
  const booking = await lock<Booking>(tx, 'bookings', id)
  if (!booking || booking.user_id !== userId) throw notFound()
  return booking
}

// Крок 1: притримати слот на 5 хвилин
bookingRoutes.post('/', async (req, res) => {
  const user = currentUser(res).id
  const { stationId, connectorId, start } = parse(bookingBody, req.body)
  const view = await transaction(async (tx) => {
    // Замикаємо водія та станцію. Якщо двоє натиснуть кнопку одночасно,
    // другий запит зачекає й побачить, що слот уже зайнятий
    await lock(tx, 'users', user)
    await lock(tx, 'charging_stations', stationId)
    const station = await findStation(tx, stationId)
    if (!station || !connectorOf(station, connectorId)) throw notFound()
    if (!(await hasAccess(tx, station.property, user))) throw membersOnly()
    const now = clock.now()

    // Водій тримає лише один слот: попередній непідтверджений знімаємо
    const holds = await query<{ id: number }>(
      tx,
      `SELECT id FROM bookings WHERE user_id = @user AND status = 'pending'`,
      { user },
    )
    for (const { id } of holds) {
      const old = await lock<Booking>(tx, 'bookings', id)
      // Поки чекали на замок, планувальник міг його зняти
      if (old?.status === 'pending') await update(tx, 'bookings', id, { status: 'cancelled' })
    }

    const day = toLocal(start).day
    const slots = await buildSlots(tx, station, connectorId, day, now, user)
    const slot = slots.find((item) => item.start.getTime() === start.getTime())
    if (!slot?.free) throw new AppError(409, 'slotTaken', 'Слот зайнятий або недоступний')

    // Водій не може бути у двох місцях водночас
    const own = await one(
      tx,
      `SELECT TOP 1 b.id FROM bookings AS b
       WHERE b.user_id = @user AND ${BLOCKS_SLOT} AND b.start_time < @end AND b.end_time > @start`,
      { user, now, start, end: slot.end },
    )
    if (own) throw new AppError(409, 'timeOverlap', 'На цей час у вас уже є бронювання')

    const tariff = dayOf(station, weekday(day))!
    const id = await insert(tx, 'bookings', {
      user_id: user,
      station_id: stationId,
      connector_number: connectorId,
      start_time: start,
      end_time: slot.end,
      status: 'pending',
      hold_expires_at: addMinutes(now, HOLD_MINUTES),
      created_at: now,
      // Ціни фіксуємо зараз: зміна тарифу цього бронювання вже не торкнеться
      price_per_kwh: tariff.price_per_kwh,
      session_fee: tariff.session_fee,
      idle_fee: tariff.idle_fee,
      grace_minutes: tariff.grace_minutes,
    })
    // Дочекався своєї черги (або знайшов інше місце на той самий час)
    await query(
      tx,
      `UPDATE waitlist SET status = 'booked'
       WHERE user_id = @user AND start_time = @start AND status IN ('waiting', 'offered')`,
      { user, start },
    )
    await log(tx, 'booking_created', { booking_id: id, user_id: user, station_id: stationId })
    return viewById(tx, id)
  })
  res.status(201).json(view)
})

bookingRoutes.get('/my', async (_req, res) => {
  const bookings = await query<Booking & { session_id: number | null }>(
    null,
    `SELECT b.*, c.id AS session_id FROM bookings AS b
     LEFT JOIN charging_sessions AS c ON c.booking_id = b.id
     WHERE b.user_id = @user ORDER BY b.start_time DESC, b.id DESC`,
    { user: currentUser(res).id },
  )
  const stations = await stationMap(null, bookings.map((booking) => booking.station_id))
  res.json(
    bookings.map((booking) => bookingView(booking, stations.get(booking.station_id)!, booking.session_id)),
  )
})

bookingRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const booking = await findBooking(null, id)
  if (!booking || booking.user_id !== currentUser(res).id) throw notFound()
  res.json(await viewById(null, id))
})

// Крок 2: підтвердити, поки не минуло 5 хвилин.
// Якщо станція працює в ручному режимі, далі відповідь дає власник
bookingRoutes.post('/:id/confirm', async (req, res) => {
  const user = currentUser(res).id
  const { id } = parse(idParam, req.params)
  const view = await transaction(async (tx) => {
    const found = await findBooking(tx, id)
    if (!found || found.user_id !== user) throw notFound()
    // Замок на станцію: в останню мить слот не дістанеться ще й іншому водієві
    await lock(tx, 'charging_stations', found.station_id)
    const booking = await lockOwn(tx, id, user)
    const station = (await findStation(tx, booking.station_id))!
    // Час перевіряємо й тут: планувальник міг ще не встигнути зняти слот
    const now = clock.now()
    if (booking.status !== 'pending' || booking.hold_expires_at! <= now) {
      throw new AppError(409, 'holdExpired', 'Час на підтвердження минув')
    }
    if (station.booking_mode === 'manual') {
      // Відповідь має сенс, лише поки водій ще встигає почати зарядку
      const answerUntil = addMinutes(now, OWNER_ANSWER_MINUTES)
      const latest = noShowTime(booking)
      await update(tx, 'bookings', id, {
        status: 'requested',
        hold_expires_at: answerUntil < latest ? answerUntil : latest,
      })
      await log(tx, 'booking_requested', { booking_id: id, user_id: user })
    } else {
      await update(tx, 'bookings', id, { status: 'confirmed', hold_expires_at: null })
      await log(tx, 'booking_confirmed', { booking_id: id, user_id: user })
      await notify(tx, (await findUser(tx, user))!, 'bookingConfirmed', booking, { own: true })
    }
    await notify(tx, (await findUser(tx, station.owner_id))!, 'newRequest', booking)
    return viewById(tx, id)
  })
  res.json(view)
})

bookingRoutes.post('/:id/cancel', async (req, res) => {
  const user = currentUser(res).id
  const { id } = parse(idParam, req.params)
  const view = await transaction(async (tx) => {
    const booking = await lockOwn(tx, id, user)
    const active = ['pending', 'requested', 'confirmed'].includes(booking.status)
    if (!active || (await sessionId(tx, id))) throw bookingInactive()
    await update(tx, 'bookings', id, { status: 'cancelled', hold_expires_at: null })
    await log(tx, 'booking_cancelled', { booking_id: id, user_id: user })
    return viewById(tx, id)
  })
  res.json(view)
})
