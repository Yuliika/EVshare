// Правила станцій і бронювань: вільні слоти, стан конекторів, автоматичні статуси
import { addMinutes, clock, daysBetween, fromLocal, toLocal, weekday } from './clock.js'
import { BOOKING_DAYS_AHEAD, LATE_BOOKING_MINUTES, NO_SHOW_MINUTES, SLOT_MINUTES } from './config.js'
import { insert, lock, one, query, transaction, update, type Tx, type Values } from './db.js'
import { dayOf, findUser, type Booking, type Station } from './models.js'
import { notify } from './notifications.js'

// Умова SQL «бронювання займає слот» (потрібен параметр @now).
// requested чекає на відповідь власника. Прострочені pending і requested слот уже не займають,
// навіть якщо планувальник ще не встиг їх зняти
export const BLOCKS_SLOT = `(b.status = 'confirmed'
  OR (b.status IN ('pending', 'requested') AND b.hold_expires_at > @now))`

export const noShowTime = (booking: Booking) => addMinutes(booking.start_time, NO_SHOW_MINUTES)

// Додає запис у журнал подій
export async function log(tx: Tx, eventType: string, fields: Values) {
  await insert(tx, 'event_logs', { event_type: eventType, created_at: clock.now(), ...fields })
}

// ---------- Стан конекторів ----------

interface ConnectorRow {
  station_id: number
  connector_number: number
}

// Набір конекторів виду «5/1»: номер станції та номер конектора
export const connectorKey = (stationId: number, number: number) => `${stationId}/${number}`
const keySet = (rows: ConnectorRow[]) =>
  new Set(rows.map((row) => connectorKey(row.station_id, row.connector_number)))

export async function faultyConnectors(tx: Tx): Promise<Set<string>> {
  return keySet(
    await query<ConnectorRow>(
      tx,
      `SELECT station_id, connector_number FROM event_logs
       WHERE event_type = 'incident' AND resolved_at IS NULL`,
    ),
  )
}

async function chargingConnectors(tx: Tx): Promise<Set<string>> {
  return keySet(
    await query<ConnectorRow>(
      tx,
      `SELECT b.station_id, b.connector_number FROM bookings AS b
       JOIN charging_sessions AS c ON c.booking_id = b.id WHERE c.status = 'active'`,
    ),
  )
}

function isOpen(station: Station, now: Date): boolean {
  const local = toLocal(now)
  const day = dayOf(station, weekday(local.day))
  return !!day && day.open <= local.minutes && local.minutes < day.close
}

export type ConnectorStatus = 'free' | 'charging' | 'reserved' | 'fault' | 'closed'

// Стан кожного конектора просто зараз. Три запити для будь-якої кількості станцій.
// ignoreBookingId: власне бронювання не заважає почати зарядку
export async function connectorStatuses(
  tx: Tx,
  stations: Station[],
  now: Date,
  ignoreBookingId = 0,
): Promise<Map<string, ConnectorStatus>> {
  const faulty = await faultyConnectors(tx)
  const charging = await chargingConnectors(tx)
  const reserved = keySet(
    await query<ConnectorRow>(
      tx,
      `SELECT b.station_id, b.connector_number FROM bookings AS b
       WHERE ${BLOCKS_SLOT} AND b.start_time <= @now AND b.end_time > @now AND b.id <> @ignore`,
      { now, ignore: ignoreBookingId },
    ),
  )

  const result = new Map<string, ConnectorStatus>()
  for (const station of stations) {
    const opened = isOpen(station, now)
    for (const connector of station.connectors) {
      const key = connectorKey(station.id, connector.number)
      if (faulty.has(key)) result.set(key, 'fault')
      else if (charging.has(key)) result.set(key, 'charging')
      else if (!opened) result.set(key, 'closed')
      else result.set(key, reserved.has(key) ? 'reserved' : 'free')
    }
  }
  return result
}

// ---------- Календар слотів ----------

export interface Slot {
  start: Date
  end: Date
  free: boolean
}

// Слоти на один день (день — рядок «2027-03-10» за київським часом)
export async function buildSlots(
  tx: Tx,
  station: Station,
  connectorNumber: number,
  day: string,
  now: Date,
): Promise<Slot[]> {
  const schedule = dayOf(station, weekday(day))
  const daysAhead = daysBetween(toLocal(now).day, day)
  if (!schedule || daysAhead < 0 || daysAhead > BOOKING_DAYS_AHEAD) return []

  const slots: Omit<Slot, 'free'>[] = []
  for (let minute = schedule.open; minute <= schedule.close - SLOT_MINUTES; minute += SLOT_MINUTES) {
    const start = fromLocal(day, minute)
    if (start && now < addMinutes(start, LATE_BOOKING_MINUTES)) {
      slots.push({ start, end: addMinutes(start, SLOT_MINUTES) })
    }
  }
  if (!slots.length) return []

  const key = connectorKey(station.id, connectorNumber)
  const faulty = (await faultyConnectors(tx)).has(key)
  const charging = (await chargingConnectors(tx)).has(key)
  // Два проміжки перетинаються, якщо кожен починається раніше, ніж закінчується інший
  const booked = await query<Pick<Booking, 'start_time' | 'end_time'>>(
    tx,
    `SELECT b.start_time, b.end_time FROM bookings AS b
     WHERE b.station_id = @station AND b.connector_number = @connector AND ${BLOCKS_SLOT}
       AND b.start_time < @to AND b.end_time > @from`,
    { station: station.id, connector: connectorNumber, now, from: slots[0].start, to: slots.at(-1)!.end },
  )
  return slots.map(({ start, end }) => ({
    start,
    end,
    free:
      !faulty &&
      !(charging && start <= now) &&
      !booked.some((item) => item.start_time < end && item.end_time > start),
  }))
}

// ---------- Автоматичні зміни статусів (їх запускає планувальник) ----------

// П'ять хвилин минуло без підтвердження або власник не відповів — слот знову вільний
export async function releaseExpiredHolds(now: Date): Promise<number> {
  const rows = await query<{ id: number }>(
    null,
    `SELECT id FROM bookings WHERE status IN ('pending', 'requested') AND hold_expires_at <= @now`,
    { now },
  )
  let count = 0
  for (const { id } of rows) {
    await transaction(async (tx) => {
      const booking = await lock<Booking>(tx, 'bookings', id)
      // Перевіряємо ще раз: поки чекали на замок, статус міг змінитися
      if (!booking || !['pending', 'requested'].includes(booking.status) || booking.hold_expires_at! > now) return
      if (booking.status === 'requested') {
        await notify(tx, (await findUser(tx, booking.user_id))!, 'requestRejected', booking)
      }
      await update(tx, 'bookings', id, { status: 'cancelled' })
      await log(tx, 'booking_expired', { booking_id: id, user_id: booking.user_id })
      count++
    })
  }
  return count
}

// 15 хвилин від початку слота минуло, а зарядку не почали — неявка
export async function markNoShows(now: Date): Promise<number> {
  const rows = await query<{ id: number }>(
    null,
    `SELECT b.id FROM bookings AS b LEFT JOIN charging_sessions AS c ON c.booking_id = b.id
     WHERE b.status = 'confirmed' AND b.start_time <= @latest AND c.id IS NULL`,
    { latest: addMinutes(now, -NO_SHOW_MINUTES) },
  )
  let count = 0
  for (const { id } of rows) {
    await transaction(async (tx) => {
      const booking = await lock<Booking>(tx, 'bookings', id)
      const started = await one(tx, 'SELECT id FROM charging_sessions WHERE booking_id = @id', { id })
      if (booking?.status !== 'confirmed' || started) return
      await update(tx, 'bookings', id, { status: 'no_show' })
      await log(tx, 'booking_no_show', { booking_id: id, user_id: booking.user_id })
      count++
    })
  }
  return count
}
