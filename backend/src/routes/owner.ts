// Кабінет власника: станції, тариф, запити водіїв, виплати
import { Router } from 'express'
import type sql from 'mssql'
import { z } from 'zod'
import { round1, round2 } from '../charging.js'
import { nearestCity } from '../cities.js'
import { clock } from '../clock.js'
import { GRACE_MINUTES } from '../config.js'
import { insert, lock, query, transaction, update, type Tx } from '../db.js'
import { AppError, bookingInactive, notFound } from '../errors.js'
import {
  findBooking,
  findStation,
  findUser,
  loadStations,
  stationMap,
  type Booking,
  type Station,
} from '../models.js'
import { notify } from '../notifications.js'
import { log } from '../rules.js'
import {
  idParam,
  parse,
  spotBody,
  stationBody,
  stationSettingsBody,
  tariffBody,
  type DayHours,
  type Tariff,
} from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { lockOwnProperty } from './ownerProperties.js'
import { placeView, stationSettings, stationTotals, stationViews } from '../views.js'

export const ownerRoutes = Router()
ownerRoutes.use(auth('owner'))

// ---------- Графік і тарифи ----------

interface Prices {
  pricePerKwh: number
  sessionFee: number
  idleFee: number
  graceMinutes: number
}

function checkHours(hours: DayHours[]) {
  const days = new Set(hours.map((item) => item.day))
  const wrong =
    !hours.length ||
    days.size < hours.length || // той самий день двічі
    hours.some((item) => item.open === '24:00' || item.close <= item.open)
  if (wrong) throw new AppError(422, 'badSchedule', 'Неправильний графік роботи')
}

// Простий графік: ті самі години для всіх вибраних днів
const sameHours = ({ schedule }: Tariff): DayHours[] =>
  [...new Set(schedule.days)].map((day) => ({ day, open: schedule.open, close: schedule.close }))

// Замінює графік станції: по одному рядку на кожен робочий день
async function replaceSchedule(tx: sql.Transaction, stationId: number, hours: DayHours[], prices: Prices) {
  checkHours(hours)
  await query(tx, 'DELETE FROM station_schedules_tariffs WHERE station_id = @stationId', { stationId })
  for (const item of hours) {
    await insert(tx, 'station_schedules_tariffs', {
      station_id: stationId,
      weekday: item.day,
      open_time: item.open,
      // «24:00» у базі зберігаємо як 00:00, тобто північ
      close_time: item.close === '24:00' ? '00:00' : item.close,
      price_per_kwh: round2(prices.pricePerKwh),
      session_fee: round2(prices.sessionFee),
      idle_fee: round2(prices.idleFee),
      grace_minutes: prices.graceMinutes,
    })
  }
}

// ---------- Станції ----------

async function lockOwnStation(tx: sql.Transaction, id: number, userId: number): Promise<Station> {
  await lock(tx, 'charging_stations', id)
  const station = await findStation(tx, id)
  if (!station || station.owner_id !== userId) throw notFound()
  return station
}

const viewById = async (tx: Tx, id: number) => (await stationViews(tx, [(await findStation(tx, id))!]))[0]

ownerRoutes.get('/stations', async (_req, res) => {
  const stations = await loadStations(null, 's.owner_id = @owner', { owner: currentUser(res).id })
  const totals = await stationTotals(null)
  const views = await stationViews(null, stations)
  res.json(
    views.map((view, index) => ({ ...view, ...totals(view.id), settings: stationSettings(stations[index]) })),
  )
})

// Станцію додають без об'єкта — створюємо для неї об'єкт із тією самою назвою й адресою
const ownProperty = (tx: Tx, owner: number, data: z.output<typeof stationBody>) =>
  insert(tx, 'properties', {
    owner_id: owner,
    // Власник вводить назву один раз, тож обома мовами вона однакова
    name_uk: data.name,
    name_en: data.name,
    type: 'business',
    address_uk: data.address,
    address_en: data.address,
    latitude: Number(data.lat.toFixed(5)),
    longitude: Number(data.lng.toFixed(5)),
    city: data.city ?? nearestCity(data.lat, data.lng),
    created_at: clock.now(),
  })

// Номер паркомісця не може повторюватися в межах об'єкта. Не вказали — беремо наступний
async function freeSpotNumber(tx: Tx, propertyId: number, wanted?: string, stationId = 0): Promise<string> {
  const rows = await query<{ spot_number: string }>(
    tx,
    'SELECT spot_number FROM charging_stations WHERE property_id = @propertyId AND id <> @stationId',
    { propertyId, stationId },
  )
  const taken = new Set(rows.map((row) => row.spot_number.toLowerCase()))
  if (wanted) {
    if (taken.has(wanted.toLowerCase())) throw new AppError(409, 'spotTaken', 'Таке місце в об’єкті вже є')
    return wanted
  }
  let number = 1
  while (taken.has(String(number))) number++
  return String(number)
}

ownerRoutes.post('/stations', async (req, res) => {
  const data = parse(z.union([spotBody, stationBody]), req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const isSpot = 'propertyId' in data
    const property = await lockOwnProperty(tx, isSpot ? data.propertyId : await ownProperty(tx, owner, data), owner)
    const id = await insert(tx, 'charging_stations', {
      owner_id: owner,
      property_id: property.id,
      spot_number: await freeSpotNumber(tx, property.id, isSpot ? data.spotNumber : undefined),
      charging_only: isSpot ? data.chargingOnly : true,
      name_uk: property.name_uk,
      name_en: property.name_en,
      address_uk: property.address_uk,
      address_en: property.address_en,
      latitude: property.latitude,
      longitude: property.longitude,
      city: property.city,
      has_parking: true,
      is_gated: property.gate_code !== '',
      connectors: JSON.stringify(data.connectors.map((item, index) => ({ number: index + 1, ...item }))),
      created_at: clock.now(),
    })
    await replaceSchedule(tx, id, sameHours(data), {
      pricePerKwh: data.pricePerKwh,
      sessionFee: isSpot ? data.sessionFee : 0,
      idleFee: isSpot ? data.idleFee : 0,
      graceMinutes: isSpot ? data.graceMinutes : GRACE_MINUTES,
    })
    await log(tx, 'station_created', { user_id: owner, station_id: id })
    return viewById(tx, id)
  })
  res.status(201).json(view)
})

// Лише ціна й однакові години. Повний набір налаштувань змінює запит нижче
ownerRoutes.put('/stations/:id/tariff', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const data = parse(tariffBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const old = (await lockOwnStation(tx, id, owner)).schedule[0]
    await replaceSchedule(tx, id, sameHours(data), {
      pricePerKwh: data.pricePerKwh,
      sessionFee: old.session_fee,
      idleFee: old.idle_fee,
      graceMinutes: old.grace_minutes,
    })
    await log(tx, 'tariff_changed', { user_id: owner, station_id: id })
    return viewById(tx, id)
  })
  res.json(view)
})

// Усі налаштування станції. Діють для наступних бронювань: у наявних ціни вже зафіксовано
ownerRoutes.put('/stations/:id/settings', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const data = parse(stationSettingsBody, req.body)
  const owner = currentUser(res).id
  const view = await transaction(async (tx) => {
    const old = await lockOwnStation(tx, id, owner)
    await replaceSchedule(tx, id, data.hours, data)
    await update(tx, 'charging_stations', id, {
      spot_number: await freeSpotNumber(tx, old.property_id, data.spotNumber ?? old.spot_number, id),
      charging_only: data.chargingOnly ?? old.charging_only,
      access_instructions: data.accessInstructions,
      gate_code: data.gateCode,
      booking_mode: data.bookingMode,
      power_limit_kw: data.powerLimitKw && round1(data.powerLimitKw),
      has_parking: data.hasParking,
      is_gated: data.isGated,
      is_guarded: data.isGuarded,
    })
    await log(tx, 'station_settings_changed', { user_id: owner, station_id: id })
    return stationSettings((await findStation(tx, id))!)
  })
  res.json(view)
})

// ---------- Запити водіїв (ручне підтвердження) ----------

async function requestViews(owner: number) {
  const rows = await query<Booking & { driver_name: string; car: string }>(
    null,
    `SELECT b.*, u.name AS driver_name, u.car_brand + ' ' + u.car_model AS car
     FROM bookings AS b
     JOIN charging_stations AS s ON s.id = b.station_id
     JOIN users AS u ON u.id = b.user_id
     WHERE s.owner_id = @owner AND b.status = 'requested' AND b.hold_expires_at > @now
     ORDER BY b.start_time`,
    { owner, now: clock.now() },
  )
  const stations = await stationMap(null, rows.map((row) => row.station_id))
  return rows.map((row) => ({
    ...placeView(stations.get(row.station_id)!, row.connector_number),
    id: row.id,
    driverName: row.driver_name,
    car: row.car.trim(),
    start: row.start_time,
    end: row.end_time,
    expiresAt: row.hold_expires_at,
  }))
}

ownerRoutes.get('/requests', async (_req, res) => {
  res.json(await requestViews(currentUser(res).id))
})

async function answerRequest(id: number, owner: number, approve: boolean) {
  await transaction(async (tx) => {
    const found = await findBooking(tx, id)
    const station = found && (await findStation(tx, found.station_id))
    if (!station || station.owner_id !== owner) throw notFound()
    await lock(tx, 'charging_stations', station.id)
    const booking = (await lock<Booking>(tx, 'bookings', id))!
    // Поки власник думав, водій міг скасувати, а час на відповідь — минути
    if (booking.status !== 'requested' || booking.hold_expires_at! <= clock.now()) throw bookingInactive()
    await update(tx, 'bookings', id, { status: approve ? 'confirmed' : 'cancelled', hold_expires_at: null })
    const driver = (await findUser(tx, booking.user_id))!
    await notify(tx, driver, approve ? 'requestApproved' : 'requestRejected', booking)
    await log(tx, approve ? 'request_approved' : 'request_rejected', {
      booking_id: id,
      user_id: owner,
      station_id: station.id,
    })
  })
}

for (const answer of ['approve', 'reject']) {
  ownerRoutes.post(`/requests/:id/${answer}`, async (req, res) => {
    const { id } = parse(idParam, req.params)
    const owner = currentUser(res).id
    await answerRequest(id, owner, answer === 'approve')
    res.json(await requestViews(owner))
  })
}

// ---------- Дохід і виплати ----------

async function earnings(tx: Tx, user: number) {
  const sums = await query<{ type: string; total: number }>(
    tx,
    'SELECT type, SUM(amount) AS total FROM financial_transactions WHERE user_id = @user GROUP BY type',
    { user },
  )
  const sum = (type: string) => sums.find((row) => row.type === type)?.total ?? 0
  const payouts = await query<{ id: number; amount: number; created_at: Date; status: string }>(
    tx,
    `SELECT id, amount, created_at, status FROM financial_transactions
     WHERE user_id = @user AND type = 'payout' ORDER BY created_at DESC, id DESC`,
    { user },
  )
  return {
    revenue: round2(sum('owner_income') + sum('service_fee')),
    fee: sum('service_fee'),
    balance: round2(sum('owner_income') - sum('payout')),
    payouts: payouts.map((item) => ({
      id: item.id,
      amount: item.amount,
      createdAt: item.created_at,
      status: item.status === 'completed' ? 'paid' : 'processing',
    })),
  }
}

ownerRoutes.get('/earnings', async (_req, res) => {
  res.json(await earnings(null, currentUser(res).id))
})

// Замовляє виплату всього доступного залишку
ownerRoutes.post('/payouts', async (_req, res) => {
  const user = currentUser(res).id
  const view = await transaction(async (tx) => {
    await lock(tx, 'users', user) // подвійне натискання не виведе гроші двічі
    const { balance } = await earnings(tx, user)
    if (balance <= 0) throw new AppError(409, 'nothingToPay', 'Немає коштів для виплати')
    await insert(tx, 'financial_transactions', {
      user_id: user,
      type: 'payout',
      status: 'processing',
      amount: balance,
      created_at: clock.now(),
    })
    await log(tx, 'payout_requested', { user_id: user })
    return earnings(tx, user)
  })
  res.status(201).json(view)
})
