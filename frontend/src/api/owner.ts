// Кабінет власника: станції, тарифи, виплати
import { get, post, put } from './client'
import type { Earnings, OwnerStation, Schedule, Station, StationInput } from './types'

export function getMyStations(): Promise<OwnerStation[]> {
  return get('/owner/stations')
}

export function createStation(input: StationInput): Promise<Station> {
  return post('/owner/stations', input)
}

// Новий тариф діє для наступних бронювань: у наявних ціна вже зафіксована
export async function updateTariff(
  id: number,
  pricePerKwh: number,
  schedule: Schedule,
): Promise<void> {
  await put(`/owner/stations/${id}/tariff`, { pricePerKwh, schedule })
}

export function getEarnings(): Promise<Earnings> {
  return get('/owner/earnings')
}

// Виводить увесь доступний залишок
export function requestPayout(): Promise<Earnings> {
  return post('/owner/payouts')
}
