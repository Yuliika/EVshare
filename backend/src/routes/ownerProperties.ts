// Кабінет власника: об'єкти, правила доступу, мешканці, спільний тариф, простої
import { Router } from 'express'
import type sql from 'mssql'
import { finishSession, readNow, round2, withBooking } from '../charging.js'
import { clock } from '../clock.js'
import { insert, lock, one, query, transaction, update, type Tx } from '../db.js'
import { AppError, notFound } from '../errors.js'
import {
  findProperty,
  findStation,
  loadProperties,
  type ChargingSession,
  type Property,
  type User,
} from '../models.js'
import { log } from '../rules.js'
import {
  idParam,
  memberBody,
  memberParam,
  newPropertyBody,
  parse,
  propertyBody,
  propertyTariffBody,
  releaseBody,
} from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { propertyViews, sessionStage, stationName } from '../views.js'

export const ownerPropertyRoutes = Router()
ownerPropertyRoutes.use(auth('owner'))

interface Report {
  property_id: number
  sessions: number
  energy: number
  revenue: number
  idle_sessions: number
  idle_minutes: number
  idle_revenue: number
}

interface IdleRow {
  id: number
  property_id: number
  station_id: number
  driver_name: string
  started_at: Date
  idle_minutes: number
  idle_cost: number
}

const RECENT_IDLES = 5

// Усе, що власник бачить про свої об'єкти: місця, правила, мешканці, звіт і хто стоїть зараз
async function ownerViews(tx: Tx, owner: number, onlyId?: number) {
  const values = { owner, only: onlyId ?? null }
  const mine = 'p.owner_id = @owner AND (@only IS NULL OR p.id = @only)'
  const properties = await loadProperties(tx, mine, values)
  const views = await propertyViews(tx, properties)
  const from = `FROM charging_sessions AS c
    JOIN bookings AS b ON b.id = c.booking_id
    JOIN charging_stations AS s ON s.id = b.station_id
    JOIN properties AS p ON p.id = s.property_id
    JOIN users AS u ON u.id = b.user_id
    WHERE ${mine}`

  const reports = await query<Report>(
    tx,
    `SELECT s.property_id, COUNT(*) AS sessions, SUM(c.energy_kwh) AS energy, SUM(c.total_cost) AS revenue,
       SUM(IIF(c.idle_minutes > 0, 1, 0)) AS idle_sessions, SUM(c.idle_minutes) AS idle_minutes,
       SUM(c.idle_cost) AS idle_revenue
     ${from} AND c.status = 'completed' GROUP BY s.property_id`,
    values,
  )
  const idles = await query<IdleRow>(
    tx,
    `SELECT * FROM (
       SELECT c.id, s.property_id, s.id AS station_id, u.name AS driver_name, c.started_at, c.idle_minutes, c.idle_cost,
         ROW_NUMBER() OVER (PARTITION BY s.property_id ORDER BY c.started_at DESC) AS number
       ${from} AND c.status = 'completed' AND c.idle_minutes > 0
     ) AS recent WHERE number <= ${RECENT_IDLES} ORDER BY number`,
    values,
  )
  const active = await query<ChargingSession & { property_id: number; driver_name: string; car: string }>(
    tx,
    `SELECT c.*, s.property_id, u.name AS driver_name, u.car_brand + ' ' + u.car_model AS car
     ${from} AND c.status = 'active' ORDER BY c.started_at`,
    values,
  )
  const members = await query<{ id: number; property_id: number; name: string; email: string }>(
    tx,
    `SELECT u.id, m.property_id, u.name, u.email FROM property_members AS m
     JOIN users AS u ON u.id = m.user_id JOIN properties AS p ON p.id = m.property_id
     WHERE ${mine} ORDER BY u.name`,
    values,
  )

  const now = clock.now()
  const visits: { propertyId: number; [field: string]: unknown }[] = []
  for (const row of active) {
    const full = await withBooking(tx, row)
    const reading = readNow(full, now)
    visits.push({
      propertyId: row.property_id,
      sessionId: row.id,
      stationId: full.station.id,
      connectorId: full.booking.connector_number,
      station: stationName(full.station),
      driverName: row.driver_name,
      car: row.car.trim(),
      startedAt: row.started_at,
      stage: sessionStage(full, reading),
      idleMinutes: reading.idleMinutes,
      idleCost: reading.idleCost,
    })
  }

  return views.map((view, index) => {
    const property = properties[index]
    const report = reports.find((row) => row.property_id === view.id)
    const spot = new Map(view.stations.map((station) => [station.id, station.name]))
    return {
      ...view,
      accessInstructions: property.access_instructions,
      gateCode: property.gate_code,
      members: members
        .filter((row) => row.property_id === view.id)
        .map(({ id, name, email }) => ({ id, name, email })),
      visits: visits.filter((visit) => visit.propertyId === view.id),
      report: {
        sessions: report?.sessions ?? 0,
        energyKwh: report?.energy ?? 0,
        revenue: report?.revenue ?? 0,
        idleSessions: report?.idle_sessions ?? 0,
        idleMinutes: report?.idle_minutes ?? 0,
        idleRevenue: report?.idle_revenue ?? 0,
        recent: idles
          .filter((row) => row.property_id === view.id)
          .map((row) => ({
            sessionId: row.id,
            station: spot.get(row.station_id)!,
            driverName: row.driver_name,
            startedAt: row.started_at,
            idleMinutes: row.idle_minutes,
            idleCost: row.idle_cost,
          })),
      },
    }
  })
}

const viewById = async (tx: Tx, owner: number, id: number) => (await ownerViews(tx, owner, id))[0]

// Чужий об'єкт «не існує»
export async function lockOwnProperty(tx: sql.Transaction, id: number, owner: number): Promise<Property> {
  await lock(tx, 'properties', id)
  const property = await findProperty(tx, id)
  if (!property || property.owner_id !== owner) throw notFound()
  return property
}

ownerPropertyRoutes.get('/', async (_req, res) => {
  res.json(await ownerViews(null, currentUser(res).id))
})

ownerPropertyRoutes.post('/', async (req, res) => {
  const data = parse(newPropertyBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const id = await insert(tx, 'properties', {
      owner_id: owner,
      type: data.type,
      city: data.city,
      latitude: Number(data.lat.toFixed(5)),
      longitude: Number(data.lng.toFixed(5)),
      created_at: clock.now(),
      ...textFields(data),
    })
    await log(tx, 'property_created', { user_id: owner })
    return viewById(tx, owner, id)
  })
  res.status(201).json(view)
})

// Власник вводить назву, адресу й опис один раз, тож обома мовами вони однакові
const textFields = (data: ReturnType<typeof propertyBody.parse>) => ({
  name_uk: data.name,
  name_en: data.name,
  address_uk: data.address,
  address_en: data.address,
  description_uk: data.description,
  description_en: data.description,
  access_mode: data.accessMode,
  access_instructions: data.accessInstructions,
  gate_code: data.gateCode,
})

ownerPropertyRoutes.put('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const data = parse(propertyBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const old = await lockOwnProperty(tx, id, owner)
    const changes = textFields(data)
    // Текст не змінювали — англійський переклад лишаємо
    if (data.name === old.name_uk) changes.name_en = old.name_en
    if (data.address === old.address_uk) changes.address_en = old.address_en
    if (data.description === old.description_uk) changes.description_en = old.description_en
    await update(tx, 'properties', id, { type: data.type, ...changes })
    await log(tx, 'property_changed', { user_id: owner })
    return viewById(tx, owner, id)
  })
  res.json(view)
})

// Одна ціна, плата за простій і пільговий час для всіх місць. Години роботи не змінюються.
// Наявні бронювання зберігають старі ціни
ownerPropertyRoutes.put('/:id/tariff', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const data = parse(propertyTariffBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    await lockOwnProperty(tx, id, owner)
    await query(
      tx,
      `UPDATE station_schedules_tariffs
       SET price_per_kwh = @price, session_fee = @sessionFee, idle_fee = @idleFee, grace_minutes = @grace
       WHERE station_id IN (SELECT id FROM charging_stations WHERE property_id = @id)`,
      {
        id,
        price: round2(data.pricePerKwh),
        sessionFee: round2(data.sessionFee),
        idleFee: round2(data.idleFee),
        grace: data.graceMinutes,
      },
    )
    await log(tx, 'property_tariff_changed', { user_id: owner })
    return viewById(tx, owner, id)
  })
  res.json(view)
})

// ---------- Мешканці та працівники ----------

ownerPropertyRoutes.post('/:id/members', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const { email } = parse(memberBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    await lockOwnProperty(tx, id, owner)
    const driver = await one<User>(tx, `SELECT * FROM users WHERE email = @email AND role = 'driver'`, { email })
    if (!driver) throw new AppError(404, 'driverNotFound', 'Водія з такою поштою немає')
    const values = { property_id: id, user_id: driver.id }
    const known = await one(
      tx,
      'SELECT id FROM property_members WHERE property_id = @property_id AND user_id = @user_id',
      values,
    )
    if (!known) await insert(tx, 'property_members', values)
    return viewById(tx, owner, id)
  })
  res.json(view)
})

ownerPropertyRoutes.delete('/:id/members/:userId', async (req, res) => {
  const { id, userId } = parse(memberParam, req.params)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    await lockOwnProperty(tx, id, owner)
    await query(tx, 'DELETE FROM property_members WHERE property_id = @id AND user_id = @userId', { id, userId })
    return viewById(tx, owner, id)
  })
  res.json(view)
})

// ---------- Ручне звільнення місця ----------

// Авто вже зарядилося, а водій не натиснув «Забрати авто» (або авто відігнали).
// Перервати саму зарядку власник не може
ownerPropertyRoutes.post('/stations/:id/release', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const { connectorId } = parse(releaseBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const station = await findStation(tx, id)
    if (!station || station.owner_id !== owner) throw notFound()
    const found = await one<{ id: number; user_id: number }>(
      tx,
      `SELECT c.id, b.user_id FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id
       WHERE b.station_id = @id AND b.connector_number = @connectorId AND c.status = 'active'`,
      { id, connectorId },
    )
    const empty = new AppError(409, 'spotEmpty', 'На цьому місці вже нікого немає')
    if (!found) throw empty
    const driver = (await lock<User>(tx, 'users', found.user_id))!
    const session = (await lock<ChargingSession>(tx, 'charging_sessions', found.id))!
    if (session.status !== 'active') throw empty // водій устиг забрати авто сам
    const full = await withBooking(tx, session)
    const now = clock.now()
    if (!readNow(full, now).full) throw new AppError(409, 'stillCharging', 'Авто ще заряджається')
    await finishSession(tx, full, driver, now, 'spotReleased')
    await log(tx, 'spot_released', { user_id: owner, station_id: id, connector_number: connectorId })
    return viewById(tx, owner, station.property_id)
  })
  res.json(view)
})
