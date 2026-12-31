// Перетворює записи бази на відповіді для сайту. Форма відповідей описана
// ще й на сайті: frontend/src/api/types.ts. Час у JSON має вигляд "2027-01-15T10:30:00.000Z"
import { readNow, type FullSession, type Reading } from './charging.js'
import { addMinutes, clock, toLocal, weekday } from './clock.js'
import { EARLY_START_MINUTES } from './config.js'
import { query, type Tx } from './db.js'
import {
  connectorOf,
  dayOf,
  loadStations,
  powerOf,
  type Booking,
  type Property,
  type Station,
  type User,
} from './models.js'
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

// Назва паркомісця складається з об'єкта й номера: «ЖК «Левова брама», місце 3»
export const stationName = ({ property, spot_number }: Station) => ({
  uk: `${property.name_uk}, місце ${spot_number}`,
  en: `${property.name_en}, spot ${spot_number}`,
})
const address = (item: Property) => ({ uk: item.address_uk, en: item.address_en })

// Коротко про об'єкт. Без коду шлагбаума: це бачать усі
export const propertyBrief = (property: Property) => ({
  id: property.id,
  name: { uk: property.name_uk, en: property.name_en },
  type: property.type,
  accessMode: property.access_mode,
})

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
    graceMinutes: tariff.grace_minutes,
    spotNumber: station.spot_number,
    chargingOnly: station.charging_only,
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
      property: propertyBrief(station.property),
      spotNumber: station.spot_number,
      chargingOnly: station.charging_only,
      name: stationName(station),
      address: address(station.property),
      city: station.city,
      lat: station.latitude,
      lng: station.longitude,
      pricePerKwh: tariff.price_per_kwh,
      sessionFee: tariff.session_fee,
      idleFee: tariff.idle_fee,
      graceMinutes: tariff.grace_minutes,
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

// Об'єкти разом із місцями. canBook: чи може бронювати саме цей користувач
// (null — невідомо, бо людина не увійшла або вона не водій)
export async function propertyViews(tx: Tx, properties: Property[], user?: User) {
  const list = JSON.stringify(properties.map((property) => property.id))
  const stations = await loadStations(
    tx,
    's.property_id IN (SELECT CAST(value AS INT) FROM OPENJSON(@list))',
    { list },
  )
  const views = Map.groupBy(await stationViews(tx, stations), (view) => view.property.id)
  const memberOf = new Set(
    user?.role === 'driver'
      ? (
          await query<{ property_id: number }>(tx, 'SELECT property_id FROM property_members WHERE user_id = @id', {
            id: user.id,
          })
        ).map((row) => row.property_id)
      : [],
  )
  return properties.map((property) => ({
    ...propertyBrief(property),
    ownerId: property.owner_id,
    address: address(property),
    description: { uk: property.description_uk, en: property.description_en },
    city: property.city,
    lat: property.latitude,
    lng: property.longitude,
    hasGateCode: property.gate_code !== '', // сам код видно лише після бронювання
    canBook: user?.role === 'driver' ? property.access_mode === 'public' || memberOf.has(property.id) : null,
    // Місця за номером: 2 стоїть перед 10
    stations: (views.get(property.id) ?? []).sort((a, b) =>
      a.spotNumber.localeCompare(b.spotNumber, 'uk', { numeric: true }),
    ),
  }))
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
      property: propertyBrief(station.property),
      spotNumber: station.spot_number,
      name: stationName(station),
      address: address(station.property),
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
    graceMinutes: booking.grace_minutes,
    sessionId,
    // Код шлагбаума бачить лише водій, чиє бронювання підтверджено й ще діє
    access:
      booking.status === 'confirmed'
        ? {
            instructions: station.access_instructions || station.property.access_instructions,
            gateCode: station.gate_code || station.property.gate_code,
          }
        : null,
  }
}

// charging: заряджається, grace: стоїть безкоштовно, idle: іде плата за простій, done: авто забрали
export function sessionStage({ session, booking }: FullSession, reading: Reading | null) {
  if (session.status !== 'active' || !reading) return 'done'
  if (!reading.full) return 'charging'
  return reading.idleMinutes > booking.grace_minutes ? 'idle' : 'grace'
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
    stage: sessionStage(full, live),
    percent: live ? live.percent : session.end_percent,
    powerKw: live ? live.powerKw : 0,
    energyKwh: live ? live.energyKwh : session.energy_kwh,
    minutes: live ? live.minutes : session.duration_minutes,
    pricePerKwh: session.price_per_kwh,
    sessionFee: session.session_fee,
    idleFee: booking.idle_fee,
    graceMinutes: booking.grace_minutes,
    idleMinutes: live ? live.idleMinutes : session.idle_minutes,
    idleCost: live ? live.idleCost : session.idle_cost,
    cost: live ? live.cost : session.total_cost,
    paid: session.paid,
    paymentMethod: session.payment_method,
  }
}
