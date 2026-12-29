// Правила сервісу: стани конекторів, вільні слоти, перебіг зарядки.
// На етапі 3 ці правила переїдуть на сервер
import type { Database, StoredBooking, StoredSession, StoredStation } from './storage'
import {
  ApiError,
  type Booking,
  type ConnectorStatus,
  type Place,
  type Schedule,
  type Session,
  type Slot,
  type Station,
} from './types'

const MINUTE = 60_000
export const SLOT_MINUTES = 30
export const HOLD_MINUTES = 5 // скільки тримаємо непідтверджений слот
const EARLY_START_MINUTES = 10 // за скільки до слота вже можна заряджатися
const MIN_LEFT_MINUTES = 10 // поточний слот пропонуємо, якщо лишилося хоча б стільки
export const SERVICE_FEE = 0.1 // комісія сервісу 10%

export const toIso = (ms: number) => new Date(ms).toISOString()
export const round2 = (value: number) => Math.round(value * 100) / 100

// Шукає запис за номером або повертає помилку «не знайдено»
export function findById<T extends { id: number }>(list: T[], id: number): T {
  const item = list.find((entry) => entry.id === id)
  if (!item) throw new ApiError('notFound')
  return item
}

// ---------- Графік роботи ----------

// "08:30" → 510 хвилин від початку доби
export function toMinutes(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function isOpen(schedule: Schedule, now: number) {
  const date = new Date(now)
  const minutes = date.getHours() * 60 + date.getMinutes()
  return (
    schedule.days.includes(date.getDay()) &&
    minutes >= toMinutes(schedule.open) &&
    minutes < toMinutes(schedule.close)
  )
}

// ---------- Стан конектора ----------

// Псевдовипадкове число 0..99: для однакових a і b воно завжди однакове
export function hash(a: number, b: number) {
  let value = Math.imul(a + 17, 73856093) ^ Math.imul(b + 31, 19349663)
  value = Math.imul(value ^ (value >>> 13), 1274126177)
  return ((value ^ (value >>> 16)) >>> 0) % 100
}

// Вдає інших водіїв: приблизно чверть слотів тестових станцій уже зайнята.
// Станції, які додали ви (номери від 1000), вільні
function takenByOthers(connectorId: number, time: number): ConnectorStatus | null {
  if (connectorId >= 1000) return null
  const value = hash(connectorId, Math.floor(time / (SLOT_MINUTES * MINUTE)))
  if (value < 15) return 'charging'
  if (value < 26) return 'reserved'
  return null
}

const hasFault = (db: Database, connectorId: number) =>
  db.incidents.some((item) => item.connectorId === connectorId && !item.resolvedAt)

const holdsSlot = (booking: StoredBooking) =>
  booking.status === 'pending' || booking.status === 'confirmed'

export function connectorStatus(
  db: Database,
  station: StoredStation,
  connectorId: number,
  now: number,
  ignoreBookingId?: number, // власне бронювання не заважає почати зарядку
): ConnectorStatus {
  if (hasFault(db, connectorId)) return 'fault'
  if (db.sessions.some((s) => s.active && s.connectorId === connectorId)) return 'charging'
  if (!isOpen(station.schedule, now)) return 'closed'
  const booked = db.bookings.some(
    (b) =>
      b.id !== ignoreBookingId &&
      b.connectorId === connectorId &&
      holdsSlot(b) &&
      Date.parse(b.start) <= now &&
      Date.parse(b.end) > now,
  )
  if (booked) return 'reserved'
  return takenByOthers(connectorId, now) ?? 'free'
}

export function toStation(db: Database, station: StoredStation, now: number): Station {
  return {
    ...station,
    connectors: station.connectors.map((connector) => ({
      ...connector,
      status: connectorStatus(db, station, connector.id, now),
    })),
  }
}

// ---------- Календар слотів ----------

// date — день у вигляді "2027-01-15"
export function buildSlots(
  db: Database,
  station: StoredStation,
  connectorId: number,
  date: string,
  now: number,
): Slot[] {
  const [year, month, day] = date.split('-').map(Number)
  if (!station.schedule.days.includes(new Date(year, month - 1, day).getDay())) return []

  const slots: Slot[] = []
  const close = toMinutes(station.schedule.close)
  const fault = hasFault(db, connectorId)
  for (
    let minute = toMinutes(station.schedule.open);
    minute + SLOT_MINUTES <= close;
    minute += SLOT_MINUTES
  ) {
    const start = new Date(year, month - 1, day, 0, minute).getTime()
    const end = start + SLOT_MINUTES * MINUTE
    if (end - now < MIN_LEFT_MINUTES * MINUTE) continue // уже минув

    const booked = db.bookings.some(
      (b) =>
        b.connectorId === connectorId &&
        holdsSlot(b) &&
        Date.parse(b.start) < end &&
        Date.parse(b.end) > start,
    )
    const chargingNow =
      start <= now && db.sessions.some((s) => s.active && s.connectorId === connectorId)
    slots.push({
      start: toIso(start),
      end: toIso(end),
      free: !fault && !booked && !chargingNow && !takenByOthers(connectorId, start),
    })
  }
  return slots
}

// ---------- Зарядка ----------

// Рахує, скільки енергії отримало авто. Показ пришвидшений: 1 секунда = 1 хвилина зарядки
export function simulate(session: StoredSession, stationPowerKw: number, now: number) {
  const elapsed = Math.max(0, Math.floor((now - Date.parse(session.startedAt)) / 1000))
  const need = (session.batteryKwh * (100 - session.startPercent)) / 100
  // Авто приймає не більше, ніж 1,5 ємності батареї за годину
  const maxPower = Math.min(stationPowerKw, session.batteryKwh * 1.5)

  let energy = 0
  let minutes = 0
  let power = maxPower
  while (minutes < elapsed && energy < need) {
    const percent = session.startPercent + (energy / session.batteryKwh) * 100
    // Після 80% авто бере дедалі менше, щоб берегти батарею
    power = percent < 80 ? maxPower : maxPower * Math.max(0.2, 1 - (percent - 80) / 25)
    energy = Math.min(need, energy + power / 60)
    minutes++
  }
  const full = energy >= need
  return {
    full,
    minutes,
    powerKw: full ? 0 : Math.round(power * 10) / 10,
    percent: full ? 100 : session.startPercent + (energy / session.batteryKwh) * 100,
    energyKwh: round2(energy),
    cost: round2(round2(energy) * session.pricePerKwh),
  }
}

const findConnector = (db: Database, stationId: number, connectorId: number) =>
  findById(findById(db.stations, stationId).connectors, connectorId)

// Завершує зарядку: записує підсумок і закриває бронювання
export function finishSession(db: Database, session: StoredSession, now: number) {
  const { powerKw } = findConnector(db, session.stationId, session.connectorId)
  const { percent, energyKwh, minutes, cost } = simulate(session, powerKw, now)
  Object.assign(session, { active: false, percent, energyKwh, minutes, cost })
  const booking = db.bookings.find((b) => b.id === session.bookingId)
  if (booking) booking.status = 'completed'
}

// Наводить лад перед кожним запитом. На сервері це робитиме фонове завдання
export function settle(db: Database, now: number) {
  // 1. Батарея повна — зарядка завершується сама
  for (const session of db.sessions.filter((s) => s.active)) {
    const { powerKw } = findConnector(db, session.stationId, session.connectorId)
    if (simulate(session, powerKw, now).full) finishSession(db, session, now)
  }
  // 2. П'ять хвилин минуло без підтвердження — слот знову вільний
  db.bookings = db.bookings.filter(
    (b) => !(b.status === 'pending' && Date.parse(b.expiresAt ?? b.end) <= now),
  )
  // 3. Слот закінчився, а зарядку не почали — неявка
  for (const booking of db.bookings) {
    const hasSession = db.sessions.some((s) => s.bookingId === booking.id)
    if (booking.status === 'confirmed' && !hasSession && Date.parse(booking.end) <= now) {
      booking.status = 'noShow'
    }
  }
}

// ---------- Перетворення записів бази на дані для сторінок ----------

export function toPlace(db: Database, stationId: number, connectorId: number): Place {
  const { id, name, address, connectors } = findById(db.stations, stationId)
  return { station: { id, name, address }, connector: findById(connectors, connectorId) }
}

export function toBooking(db: Database, booking: StoredBooking): Booking {
  return {
    ...toPlace(db, booking.stationId, booking.connectorId),
    id: booking.id,
    start: booking.start,
    end: booking.end,
    status: booking.status,
    expiresAt: booking.expiresAt,
    canStartFrom: toIso(Date.parse(booking.start) - EARLY_START_MINUTES * MINUTE),
    pricePerKwh: booking.pricePerKwh,
    sessionId: db.sessions.find((s) => s.bookingId === booking.id)?.id ?? null,
  }
}

export function toSession(db: Database, session: StoredSession, now: number): Session {
  const place = toPlace(db, session.stationId, session.connectorId)
  const live = session.active ? simulate(session, place.connector.powerKw, now) : null
  return {
    ...place,
    id: session.id,
    bookingId: session.bookingId,
    startedAt: session.startedAt,
    active: session.active,
    pricePerKwh: session.pricePerKwh,
    percent: live?.percent ?? session.percent,
    powerKw: live?.powerKw ?? 0,
    energyKwh: live?.energyKwh ?? session.energyKwh,
    minutes: live?.minutes ?? session.minutes,
    cost: live?.cost ?? session.cost,
  }
}

// Підсумок завершених зарядок станції
export function stationTotals(db: Database, stationId: number) {
  const sessions = db.sessions.filter((s) => s.stationId === stationId && !s.active)
  return {
    sessionCount: sessions.length,
    revenue: round2(sessions.reduce((sum, s) => sum + s.cost, 0)),
  }
}
