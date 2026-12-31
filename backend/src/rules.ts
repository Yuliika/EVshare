// Правила станцій і бронювань: вільні слоти, стан конекторів, автоматичні статуси
import { addMinutes, clock, daysBetween, fromLocal, toLocal, weekday } from './clock.js'
import { BOOKING_DAYS_AHEAD, LATE_BOOKING_MINUTES, NO_SHOW_MINUTES, SLOT_MINUTES } from './config.js'
import { insert, lock, one, query, transaction, update, type Tx, type Values } from './db.js'
import { dayOf, findUser, type Booking, type Station, type WaitlistEntry } from './models.js'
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

// Де зараз стоять авто. charging: ще заряджається, occupied: батарея повна, а місце не звільнили
async function chargingConnectors(tx: Tx): Promise<Map<string, 'charging' | 'occupied'>> {
  const rows = await query<ConnectorRow & { charged_at: Date | null }>(
    tx,
    `SELECT b.station_id, b.connector_number, c.charged_at FROM bookings AS b
     JOIN charging_sessions AS c ON c.booking_id = b.id WHERE c.status = 'active'`,
  )
  return new Map(
    rows.map((row) => [connectorKey(row.station_id, row.connector_number), row.charged_at ? 'occupied' : 'charging']),
  )
}

function isOpen(station: Station, now: Date): boolean {
  const local = toLocal(now)
  const day = dayOf(station, weekday(local.day))
  return !!day && day.open <= local.minutes && local.minutes < day.close
}

export type ConnectorStatus = 'free' | 'charging' | 'occupied' | 'reserved' | 'fault' | 'closed'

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
      else if (charging.has(key)) result.set(key, charging.get(key)!)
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

// Для кого рахуємо слоти. Число — номер водія, null — гість.
// 'queue' — сама черга шукає, що запропонувати: їй не заважають ті, хто ще чекає
export type Viewer = number | null | 'queue'

// Слоти кількох станцій на один день (рядок «2027-03-10» за київським часом).
// Ключ — connectorKey. Чотири запити для будь-якої кількості станцій
export async function slotsFor(
  tx: Tx,
  stations: Station[],
  day: string,
  now: Date,
  viewer: Viewer = null,
): Promise<Map<string, Slot[]>> {
  const result = new Map<string, Slot[]>()
  const daysAhead = daysBetween(toLocal(now).day, day)
  const times = new Map(
    stations.map((station) => [station.id, daysAhead < 0 || daysAhead > BOOKING_DAYS_AHEAD ? [] : daySlots(station, day, now)]),
  )
  const all = [...times.values()].flat()
  for (const station of stations) {
    for (const item of station.connectors) result.set(connectorKey(station.id, item.number), [])
  }
  if (!all.length) return result

  const faulty = await faultyConnectors(tx)
  const charging = await chargingConnectors(tx)
  const range = {
    from: new Date(Math.min(...all.map((slot) => slot.start.getTime()))),
    to: new Date(Math.max(...all.map((slot) => slot.end.getTime()))),
  }
  // Два проміжки перетинаються, якщо кожен починається раніше, ніж закінчується інший
  const booked = Map.groupBy(
    await query<ConnectorRow & Pick<Booking, 'start_time' | 'end_time'>>(
      tx,
      `SELECT b.station_id, b.connector_number, b.start_time, b.end_time FROM bookings AS b
       WHERE b.station_id IN (SELECT CAST(value AS INT) FROM OPENJSON(@list)) AND ${BLOCKS_SLOT}
         AND b.start_time < @to AND b.end_time > @from`,
      { list: JSON.stringify(stations.map((station) => station.id)), now, ...range },
    ),
    (row) => connectorKey(row.station_id, row.connector_number),
  )
  // Черга на цей час. Порт, який звільнився, спершу дістається тому, хто чекав
  const queue =
    await query<WaitlistEntry>(
      tx,
      `SELECT w.* FROM waitlist AS w
       WHERE w.property_id IN (SELECT CAST(value AS INT) FROM OPENJSON(@list))
         AND (w.status = 'waiting' OR (w.status = 'offered' AND w.offer_expires_at > @now))
         AND w.start_time >= @from AND w.start_time < @to`,
      { list: JSON.stringify([...new Set(stations.map((station) => station.property_id))]), now, ...range },
    )

  for (const station of stations) {
    for (const connector of station.connectors) {
      const key = connectorKey(station.id, connector.number)
      // Чи обіцяно порт на цей час комусь іншому
      const isPromised = (start: Date) => {
        const entries = queue.filter((entry) => entry.start_time.getTime() === start.getTime())
        const offered = entries.find(
          (entry) => entry.station_id === station.id && entry.connector_number === connector.number,
        )
        if (offered) return offered.user_id !== viewer
        if (viewer === 'queue') return false
        return entries.some(
          (entry) =>
            entry.status === 'waiting' &&
            entry.user_id !== viewer &&
            entry.property_id === station.property_id &&
            (!entry.connector_type || entry.connector_type === connector.type),
        )
      }
      result.set(
        key,
        times.get(station.id)!.map(({ start, end }) => ({
          start,
          end,
          free:
            !faulty.has(key) &&
            !(charging.has(key) && start <= now) &&
            !booked.get(key)?.some((item) => item.start_time < end && item.end_time > start) &&
            !isPromised(start),
        })),
      )
    }
  }
  return result
}

// Проміжки по 30 хвилин у межах робочого дня станції, без тих, що вже минули
function daySlots(station: Station, day: string, now: Date): Omit<Slot, 'free'>[] {
  const schedule = dayOf(station, weekday(day))
  const slots: Omit<Slot, 'free'>[] = []
  if (!schedule) return slots
  for (let minute = schedule.open; minute <= schedule.close - SLOT_MINUTES; minute += SLOT_MINUTES) {
    const start = fromLocal(day, minute)
    if (start && now < addMinutes(start, LATE_BOOKING_MINUTES)) {
      slots.push({ start, end: addMinutes(start, SLOT_MINUTES) })
    }
  }
  return slots
}

// Слоти одного порту на один день
export async function buildSlots(
  tx: Tx,
  station: Station,
  connectorNumber: number,
  day: string,
  now: Date,
  viewer: Viewer = null,
): Promise<Slot[]> {
  return (await slotsFor(tx, [station], day, now, viewer)).get(connectorKey(station.id, connectorNumber)) ?? []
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
