// Перебіг зарядки. Справжньої станції немає, тому енергію рахує сам сервер
import type sql from 'mssql'
import { addMinutes } from './clock.js'
import {
  config,
  SERVICE_FEE_PERCENT,
  SLOT_WARNING_MINUTES,
} from './config.js'
import { insert, lock, query, transaction, update, type Tx } from './db.js'
import {
  connectorOf,
  findBooking,
  findStation,
  findUser,
  type Booking,
  type ChargingSession,
  type Station,
  type User,
} from './models.js'
import { notify, notifyOnce } from './notifications.js'
import { connectorKey, faultyConnectors, log } from './rules.js'
import { paymentSettings } from './schemas.js'

// Округлення: до копійок і до однієї цифри після коми
export const round2 = (value: number) => Number(value.toFixed(2))
export const round1 = (value: number) => Number(value.toFixed(1))

// Множення грошей у цілих копійках: дробові числа в JavaScript неточні (0.1 + 0.2 ≠ 0.3)
const cents = (value: number) => Math.round(value * 100)
const multiply = (a: number, b: number) => Math.round((cents(a) * cents(b)) / 100) / 100

// Плата за простій: пільгові хвилини безкоштовні, далі кожна хвилина за ставкою власника
export const idleFee = (idleMinutes: number, graceMinutes: number, feePerMinute: number) =>
  multiply(Math.max(0, idleMinutes - graceMinutes), feePerMinute)

// Показники на певний момент
export interface Reading {
  full: boolean
  minutes: number
  percent: number
  powerKw: number
  energyKwh: number
  idleMinutes: number // скільки авто стоїть уже повним
  idleCost: number
  cost: number // усе разом
}

// Зарядка разом із бронюванням і станцією
export interface FullSession {
  session: ChargingSession
  booking: Booking
  station: Station
}

export async function withBooking(tx: Tx, session: ChargingSession): Promise<FullSession> {
  const booking = (await findBooking(tx, session.booking_id))!
  return { session, booking, station: (await findStation(tx, booking.station_id))! }
}

// Рахує, скільки енергії авто отримало від початку зарядки
export function readNow({ session, booking, station }: FullSession, now: Date): Reading {
  const seconds = Math.max(0, (now.getTime() - session.started_at.getTime()) / 1000)
  const elapsed = Math.floor((seconds * config.CHARGING_SPEED) / 60)
  const battery = session.battery_kwh
  const start = session.start_percent
  const need = (battery * (100 - start)) / 100
  const stationPower = session.max_power_kw || connectorOf(station, booking.connector_number)!.powerKw
  // Авто приймає не більше, ніж 1,5 ємності батареї за годину
  const maxPower = Math.min(stationPower, battery * 1.5)

  let energy = 0
  let minutes = 0
  let power = maxPower
  while (minutes < elapsed && energy < need) {
    const percent = start + (energy / battery) * 100
    // Після 80% авто бере дедалі менше, щоб берегти батарею
    power = percent < 80 ? maxPower : maxPower * Math.max(0.2, 1 - (percent - 80) / 25)
    energy = Math.min(need, energy + power / 60)
    minutes++
  }

  const full = energy >= need
  const energyKwh = round2(energy)
  // Простій рахуємо, лише коли він платний; перші хвилини безкоштовні
  const idleMinutes = full && booking.idle_fee ? Math.min(elapsed - minutes, config.IDLE_MAX_MINUTES) : 0
  const idleCost = idleFee(idleMinutes, booking.grace_minutes, booking.idle_fee)
  return {
    full,
    minutes,
    percent: full ? 100 : start + (energy / battery) * 100,
    powerKw: full ? 0 : round1(power),
    energyKwh,
    idleMinutes,
    idleCost,
    cost: round2(multiply(energyKwh, session.price_per_kwh) + session.session_fee + idleCost),
  }
}

export async function saveMeterValue(tx: Tx, sessionId: number, reading: Reading, now: Date) {
  await insert(tx, 'meter_values', {
    session_id: sessionId,
    recorded_at: now,
    energy_kwh: reading.energyKwh,
    power_kw: reading.powerKw,
    battery_percent: round2(reading.percent),
  })
}

// Списує гроші з балансу або (несправжньої) картки, яку водій вибрав у налаштуваннях.
// Повертає, чим заплачено, або null, якщо на балансі бракує грошей.
// Рядок користувача вже має бути замкнений
export async function chargeDriver(tx: sql.Transaction, user: User, amount: number): Promise<string | null> {
  const payment = paymentSettings.parse(JSON.parse(user.payment))
  const card = payment.cards.find((item) => String(item.id) === payment.source)
  if (card) return `${card.brand} ${card.last4}`
  if (user.balance < amount) return null
  await query(tx, 'UPDATE users SET balance = balance - @amount WHERE id = @id', { amount, id: user.id })
  return 'balance'
}

// Закриває сесію, коли місце звільнилося: підсумок, статус бронювання й рух грошей.
// Водій і сесія вже мають бути замкнені
export async function finishSession(
  tx: sql.Transaction,
  full: FullSession,
  driver: User,
  now: Date,
  reason?: 'interrupted' | 'spotReleased', // чому закриваємо, якщо це зробив не водій
) {
  const { session, booking, station } = full
  const reading = readNow(full, now)
  const autoPay = paymentSettings.parse(JSON.parse(driver.payment)).autoPay
  const method = autoPay ? await chargeDriver(tx, driver, reading.cost) : null

  await update(tx, 'charging_sessions', session.id, {
    status: 'completed',
    charged_at: reading.full ? (session.charged_at ?? chargedAt(session, reading)) : null,
    ended_at: now,
    end_percent: round2(reading.percent),
    energy_kwh: reading.energyKwh,
    duration_minutes: reading.minutes,
    idle_minutes: reading.idleMinutes,
    idle_cost: reading.idleCost,
    total_cost: reading.cost,
    paid: method !== null,
    payment_method: method,
  })
  await saveMeterValue(tx, session.id, reading, now)
  await update(tx, 'bookings', booking.id, { status: 'completed' })

  const fee = Math.round((cents(reading.cost) * SERVICE_FEE_PERCENT) / 100) / 100
  const income = round2(reading.cost - fee)
  const moves: [number, string, number, string][] = [
    // processing: водій ще не заплатив. Власник свої гроші отримує в будь-якому разі
    [driver.id, 'payment', round2(reading.cost - reading.idleCost), method ? 'completed' : 'processing'],
    [station.owner_id, 'service_fee', fee, 'completed'],
    [station.owner_id, 'owner_income', income, 'completed'],
  ]
  // Простій — окремим рядком, щоб у звітах було видно, скільки коштували зайняті місця
  if (reading.idleCost > 0) {
    moves.push([driver.id, 'idle_fee', reading.idleCost, method ? 'completed' : 'processing'])
  }
  for (const [user_id, type, amount, status] of moves) {
    await insert(tx, 'financial_transactions', {
      user_id,
      session_id: session.id,
      type,
      amount,
      status,
      created_at: now,
    })
  }

  if (reason) await notify(tx, driver, reason, booking)
  else if (reading.full) await notifyOnce(tx, driver, 'charge100', booking)
  const owner = (await findUser(tx, station.owner_id))!
  await notify(tx, owner, 'chargingFinished', booking)
  await notify(tx, owner, 'fundsCredited', booking, { amount: income })
  await log(tx, 'charging_finished', {
    booking_id: booking.id,
    user_id: driver.id,
    station_id: station.id,
    connector_number: booking.connector_number,
  })
}

// Записує показники всіх зарядок, повідомляє водіїв і завершує те, що час завершити
export async function recordActiveSessions(now: Date) {
  const rows = await query<{ id: number; user_id: number }>(
    null,
    `SELECT c.id, b.user_id FROM charging_sessions AS c JOIN bookings AS b ON b.id = c.booking_id
     WHERE c.status = 'active'`,
  )
  if (!rows.length) return
  const faulty = await faultyConnectors(null)
  for (const row of rows) {
    await transaction(async (tx) => {
      const driver = (await lock<User>(tx, 'users', row.user_id))!
      const session = await lock<ChargingSession>(tx, 'charging_sessions', row.id)
      if (session?.status === 'active') {
        await recordSession(tx, await withBooking(tx, session), driver, faulty, now)
      }
    })
  }
}

// Коли саме наповнилася батарея (планувальник помічає це із запізненням до 5 секунд)
const chargedAt = (session: ChargingSession, reading: Reading) =>
  addMinutes(session.started_at, reading.minutes / config.CHARGING_SPEED)

async function recordSession(
  tx: sql.Transaction,
  full: FullSession,
  driver: User,
  faulty: Set<string>,
  now: Date,
) {
  const { session, booking } = full
  if (faulty.has(connectorKey(booking.station_id, booking.connector_number))) {
    return finishSession(tx, full, driver, now, 'interrupted') // конектор зламався
  }
  const reading = readNow(full, now)
  // Якщо простій платний, сесія триває, доки водій не забере авто
  if (reading.full && (!booking.idle_fee || reading.idleMinutes >= config.IDLE_MAX_MINUTES)) {
    return finishSession(tx, full, driver, now)
  }
  // Поки авто стоїть повним, лічильник не змінюється, тож записуємо його востаннє
  if (!session.charged_at) await saveMeterValue(tx, session.id, reading, now)
  if (reading.full) {
    if (!session.charged_at) {
      await update(tx, 'charging_sessions', session.id, { charged_at: chargedAt(session, reading) })
    }
    await notifyOnce(tx, driver, 'charge100', booking)
    // Нагадуємо, коли минула половина пільгового часу, і ще раз, коли пішла плата
    if (reading.idleMinutes * 2 >= booking.grace_minutes) await notifyOnce(tx, driver, 'freeSpot', booking)
    if (reading.idleMinutes > booking.grace_minutes) {
      await notifyOnce(tx, driver, 'idleStarted', booking, { amount: booking.idle_fee })
    }
  } else if (reading.percent >= 80) await notifyOnce(tx, driver, 'charge80', booking)
  if (now >= addMinutes(booking.end_time, -SLOT_WARNING_MINUTES)) {
    await notifyOnce(tx, driver, 'tenMinutes', booking)
  }
}
