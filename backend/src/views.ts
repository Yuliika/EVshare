// Перетворює записи бази на відповіді для сайту. Форма відповідей описана
// ще й на сайті: frontend/src/api/types.ts. Час у JSON має вигляд "2027-01-15T10:30:00.000Z"
import { readNow, type FullSession } from './charging.js'
import { addMinutes, clock, toLocal, weekday } from './clock.js'
import { EARLY_START_MINUTES } from './config.js'
import { query, type Tx } from './db.js'
import { connectorOf, dayOf, powerOf, type Booking, type Station, type User } from './models.js'
import { connectorKey, connectorStatuses } from './rules.js'
import { notificationSettings, paymentSettings, stationFilters, type DayHours } from './schemas.js'

export const userView = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  phoneVerified: user.phone_verified,
  role: user.role,
  avatarUrl: user.avatar && `/uploads/${user.avatar}`,
  batteryKwh: user.battery_kwh,
  carBrand: user.car_brand,
  carModel: user.car_model,
  connectorType: user.connector_type,
  maxPowerKw: user.max_power_kw,
  language: user.language,
  theme: user.theme,
  routeApp: user.route_app,
  city: user.city,
  notifications: notificationSettings.parse(JSON.parse(user.notifications)),
  defaultFilters: stationFilters.parse(JSON.parse(user.default_filters)),
  balance: user.balance,
  payment: paymentSettings.parse(JSON.parse(user.payment)),
})

// ---------- Станції ----------

export const stationName = (station: Station) => ({ uk: station.name_uk, en: station.name_en })
const stationAddress = (station: Station) => ({ uk: station.address_uk, en: station.address_en })

// 510 хвилин → «08:30», а північ наприкінці доби → «24:00»
const timeText = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

const stationHours = (station: Station): DayHours[] =>
  station.schedule.map((row) => ({ day: row.weekday, open: timeText(row.open), close: timeText(row.close) }))

const amenities = (station: Station) => ({
  parking: station.has_parking,
  gated: station.is_gated,
  guarded: station.is_guarded,
  alwaysOpen: station.schedule.length === 7 && station.schedule.every((row) => row.close - row.open === 1440),
})

// Налаштування для власника. Іншим не віддавати: тут код шлагбаума
export function stationSettings(station: Station) {
  const tariff = station.schedule[0]
  return {
    pricePerKwh: tariff.price_per_kwh,
    sessionFee: tariff.session_fee,
    idleFee: tariff.idle_fee,
    hours: stationHours(station),
    accessInstructions: station.access_instructions,
    gateCode: station.gate_code,
    bookingMode: station.booking_mode,
    powerLimitKw: station.power_limit_kw,
    hasParking: station.has_parking,
    isGated: station.is_gated,
    isGuarded: station.is_guarded,
  }
}

export async function stationViews(tx: Tx, stations: Station[]) {
  const now = clock.now()
  const statuses = await connectorStatuses(tx, stations, now)
  const today = weekday(toLocal(now).day)
  return stations.map((station) => {
    const tariff = dayOf(station, today) ?? station.schedule[0]
    const hours = stationHours(station)
    return {
      id: station.id,
      ownerId: station.owner_id,
      name: stationName(station),
      address: stationAddress(station),
      city: station.city,
      lat: station.latitude,
      lng: station.longitude,
      pricePerKwh: tariff.price_per_kwh,
      sessionFee: tariff.session_fee,
      idleFee: tariff.idle_fee,
      // Спрощено: години першого робочого дня
      schedule: { days: hours.map((item) => item.day), open: hours[0].open, close: hours[0].close },
      hours,
      amenities: amenities(station),
      bookingMode: station.booking_mode,
      connectors: station.connectors.map((item) => ({
        id: item.number,
        type: item.type,
        powerKw: powerOf(station, item),
        status: statuses.get(connectorKey(station.id, item.number))!,
      })),
    }
  })
}

// Для кожної станції: кількість завершених зарядок і скільки за них заплатили
export async function stationTotals(tx: Tx) {
  const rows = await query<{ station_id: number; count: number; revenue: number }>(
    tx,
    `SELECT b.station_id, COUNT(*) AS [count], SUM(c.total_cost) AS revenue
     FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id
     WHERE c.status = 'completed' GROUP BY b.station_id`,
  )
  const byStation = new Map(rows.map((row) => [row.station_id, row]))
  return (stationId: number) => ({
    sessionCount: byStation.get(stationId)?.count ?? 0,
    revenue: byStation.get(stationId)?.revenue ?? 0,
  })
}

export function placeView(station: Station, connectorNumber: number) {
  const connector = connectorOf(station, connectorNumber)!
  return {
    station: {
      id: station.id,
      name: stationName(station),
      address: stationAddress(station),
      lat: station.latitude,
      lng: station.longitude,
    },
    connector: { id: connectorNumber, type: connector.type, powerKw: connector.powerKw },
  }
}

// ---------- Бронювання й зарядка ----------

export function bookingView(booking: Booking, station: Station, sessionId: number | null) {
  const waiting = booking.status === 'pending' || booking.status === 'requested'
  return {
    ...placeView(station, booking.connector_number),
    id: booking.id,
    start: booking.start_time,
    end: booking.end_time,
    status: booking.status,
    expiresAt: waiting ? booking.hold_expires_at : null,
    canStartFrom: addMinutes(booking.start_time, -EARLY_START_MINUTES),
    pricePerKwh: booking.price_per_kwh,
    sessionFee: booking.session_fee,
    idleFee: booking.idle_fee,
    sessionId,
    // Код шлагбаума бачить лише водій, чиє бронювання підтверджено й ще діє
    access:
      booking.status === 'confirmed'
        ? { instructions: station.access_instructions, gateCode: station.gate_code }
        : null,
  }
}

export function sessionView(full: FullSession, now: Date) {
  const { session, booking, station } = full
  const active = session.status === 'active'
  // Зарядка триває — рахуємо показники зараз, завершилася — беремо збережений підсумок
  const live = active ? readNow(full, now) : null
  return {
    ...placeView(station, booking.connector_number),
    id: session.id,
    bookingId: booking.id,
    startedAt: session.started_at,
    active,
    percent: live ? live.percent : session.end_percent,
    powerKw: live ? live.powerKw : 0,
    energyKwh: live ? live.energyKwh : session.energy_kwh,
    minutes: live ? live.minutes : session.duration_minutes,
    pricePerKwh: session.price_per_kwh,
    sessionFee: session.session_fee,
    idleFee: booking.idle_fee,
    idleMinutes: live ? live.idleMinutes : session.idle_minutes,
    idleCost: live ? live.idleCost : session.idle_cost,
    cost: live ? live.cost : session.total_cost,
    paid: session.paid,
    paymentMethod: session.payment_method,
  }
}
