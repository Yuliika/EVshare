// Кабінет власника: станції, тарифи, виплати
import { findById, round2, SERVICE_FEE, stationTotals, toIso, toMinutes, toStation } from './logic'
import { request, requireUser, type Database } from './storage'
import {
  ApiError,
  type Earnings,
  type OwnerStation,
  type Schedule,
  type Station,
  type StationInput,
} from './types'

function checkTariff(pricePerKwh: number, schedule: Schedule) {
  if (!(pricePerKwh > 0 && pricePerKwh <= 100)) throw new ApiError('invalidData')
  if (!schedule.days.length || !(toMinutes(schedule.close) > toMinutes(schedule.open))) {
    throw new ApiError('badSchedule')
  }
}

export function getMyStations(): Promise<OwnerStation[]> {
  return request((db, now) => {
    const user = requireUser(db, 'owner')
    return db.stations
      .filter((s) => s.ownerId === user.id)
      .map((s) => ({ ...toStation(db, s, now), ...stationTotals(db, s.id) }))
  })
}

export function createStation(input: StationInput): Promise<Station> {
  return request((db, now) => {
    const user = requireUser(db, 'owner')
    checkTariff(input.pricePerKwh, input.schedule)
    const name = input.name.trim()
    const address = input.address.trim()
    const validPlace = Math.abs(input.lat) <= 90 && Math.abs(input.lng) <= 180
    const validConnectors =
      input.connectors.length > 0 &&
      input.connectors.every((c) => c.powerKw > 0 && c.powerKw <= 400)
    if (!name || !address || !validPlace || !validConnectors) throw new ApiError('invalidData')

    const station = {
      ...input,
      id: db.nextId++,
      ownerId: user.id,
      // Власник вводить назву один раз, тож обома мовами вона однакова
      name: { uk: name, en: name },
      address: { uk: address, en: address },
      connectors: input.connectors.map((connector) => ({ ...connector, id: db.nextId++ })),
    }
    db.stations.push(station)
    return toStation(db, station, now)
  })
}

// Новий тариф діє для наступних бронювань: у наявних ціна вже зафіксована
export function updateTariff(id: number, pricePerKwh: number, schedule: Schedule): Promise<void> {
  return request((db) => {
    const user = requireUser(db, 'owner')
    checkTariff(pricePerKwh, schedule)
    const station = findById(db.stations.filter((s) => s.ownerId === user.id), id)
    Object.assign(station, { pricePerKwh, schedule })
  })
}

function countEarnings(db: Database, ownerId: number): Earnings {
  const revenue = db.stations
    .filter((s) => s.ownerId === ownerId)
    .reduce((sum, s) => sum + stationTotals(db, s.id).revenue, 0)
  const fee = round2(revenue * SERVICE_FEE)
  const payouts = db.payouts
    .filter((p) => p.ownerId === ownerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const paid = payouts.reduce((sum, p) => sum + p.amount, 0)
  return { revenue: round2(revenue), fee, balance: round2(revenue - fee - paid), payouts }
}

export function getEarnings(): Promise<Earnings> {
  return request((db) => countEarnings(db, requireUser(db, 'owner').id))
}

// Виводить увесь доступний залишок
export function requestPayout(): Promise<Earnings> {
  return request((db, now) => {
    const user = requireUser(db, 'owner')
    const { balance } = countEarnings(db, user.id)
    if (balance <= 0) throw new ApiError('nothingToPay')
    db.payouts.push({
      id: db.nextId++,
      ownerId: user.id,
      amount: balance,
      createdAt: toIso(now),
      status: 'processing',
    })
    return countEarnings(db, user.id)
  })
}
