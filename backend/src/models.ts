// Рядки таблиць бази та їх завантаження. Поля збігаються з database/schema.sql
import { one, query, type Tx, type Value, type Values } from './db.js'

export interface User {
  id: number
  name: string
  email: string
  password_hash: string
  role: 'driver' | 'owner' | 'admin'
  phone: string
  battery_kwh: number
  avatar: string | null // назва файлу в папці uploads
  phone_verified: boolean
  phone_code: string | null
  phone_code_expires_at: Date | null
  car_brand: string
  car_model: string
  connector_type: string | null
  max_power_kw: number | null
  language: string | null
  theme: string | null
  route_app: string
  city: string
  notifications: string // JSON
  default_filters: string // JSON
  balance: number
  payment: string // JSON
}

export interface Connector {
  number: number
  type: string
  powerKw: number
}

// Графік і ціна на один день тижня. Години — у хвилинах від півночі
export interface ScheduleDay {
  station_id: number
  weekday: number // 0 — неділя, 6 — субота
  open: number
  close: number // 1440 — північ, кінець доби
  price_per_kwh: number
  session_fee: number
  idle_fee: number
}

export interface Station {
  id: number
  owner_id: number
  name_uk: string
  name_en: string
  address_uk: string
  address_en: string
  latitude: number
  longitude: number
  city: string
  connectors: Connector[]
  has_parking: boolean
  is_gated: boolean
  is_guarded: boolean
  access_instructions: string
  gate_code: string
  booking_mode: 'instant' | 'manual'
  power_limit_kw: number | null
  schedule: ScheduleDay[]
}

export interface Booking {
  id: number
  user_id: number
  station_id: number
  connector_number: number
  start_time: Date
  end_time: Date
  status: 'pending' | 'requested' | 'confirmed' | 'completed' | 'no_show' | 'cancelled'
  hold_expires_at: Date | null
  price_per_kwh: number
  session_fee: number
  idle_fee: number
}

export interface ChargingSession {
  id: number
  booking_id: number
  status: 'active' | 'completed'
  started_at: Date
  battery_kwh: number
  start_percent: number
  end_percent: number | null
  energy_kwh: number
  duration_minutes: number
  price_per_kwh: number
  total_cost: number
  max_power_kw: number | null
  session_fee: number
  idle_minutes: number
  idle_cost: number
  paid: boolean
  payment_method: string | null
}

export interface EventLog {
  id: number
  event_type: string
  code: string | null
  user_id: number | null
  station_id: number | null
  connector_number: number | null
  booking_id: number | null
  created_at: Date
  resolved_at: Date | null
  channels: string | null
  amount: number | null
}

export async function findUser(tx: Tx, id: number): Promise<User | undefined> {
  return one<User>(tx, 'SELECT * FROM users WHERE id = @id', { id })
}

// Станції разом із графіками. Два запити для будь-якої кількості станцій
export async function loadStations(tx: Tx, where = '1 = 1', values: Values = {}): Promise<Station[]> {
  const rows = await query<Omit<Station, 'connectors' | 'schedule'> & { connectors: string }>(
    tx,
    `SELECT s.* FROM charging_stations AS s WHERE ${where} ORDER BY s.id`,
    values,
  )
  if (!rows.length) return []
  const days = await query<ScheduleDay>(
    tx,
    `SELECT t.station_id, t.weekday, t.price_per_kwh, t.session_fee, t.idle_fee,
       DATEDIFF(MINUTE, '00:00', t.open_time) AS [open],
       -- 00:00 у полі close_time означає північ, кінець доби
       ISNULL(NULLIF(DATEDIFF(MINUTE, '00:00', t.close_time), 0), 1440) AS [close]
     FROM station_schedules_tariffs AS t
     JOIN charging_stations AS s ON s.id = t.station_id
     WHERE ${where} ORDER BY t.weekday`,
    values,
  )
  const byStation = Map.groupBy(days, (item) => item.station_id)
  return rows.map((row) => ({
    ...row,
    connectors: JSON.parse(row.connectors),
    schedule: byStation.get(row.id) ?? [],
  }))
}

export async function findStation(tx: Tx, id: number): Promise<Station | undefined> {
  return (await loadStations(tx, 's.id = @id', { id }))[0]
}

// Станції за списком номерів, щоб потім швидко знаходити їх у Map
export async function stationMap(tx: Tx, ids: Value[]): Promise<Map<number, Station>> {
  const list = JSON.stringify([...new Set(ids)])
  const stations = await loadStations(tx, 's.id IN (SELECT CAST(value AS INT) FROM OPENJSON(@list))', { list })
  return new Map(stations.map((station) => [station.id, station]))
}

export async function findBooking(tx: Tx, id: number): Promise<Booking | undefined> {
  return one<Booking>(tx, 'SELECT * FROM bookings WHERE id = @id', { id })
}

export const connectorOf = (station: Station, number: number) =>
  station.connectors.find((item) => item.number === number)

// Потужність конектора з урахуванням ліміту власника
export const powerOf = (station: Station, connector: Connector) =>
  Math.min(connector.powerKw, station.power_limit_kw ?? Infinity)

// Графік і ціна на день тижня. undefined — станція зачинена
export const dayOf = (station: Station, weekday: number) =>
  station.schedule.find((item) => item.weekday === weekday)
