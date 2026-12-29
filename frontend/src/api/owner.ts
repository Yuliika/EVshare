// Кабінет власника: станції, тарифи, виплати
import { get, post, put } from './client'
import type {
  BookingRequest,
  Earnings,
  OwnerStation,
  Station,
  StationInput,
  StationSettings,
} from './types'

export function getMyStations(): Promise<OwnerStation[]> {
  return get('/owner/stations')
}

export function createStation(input: StationInput): Promise<Station> {
  return post('/owner/stations', input)
}

// Нові ціни діють для наступних бронювань: у наявних вони вже зафіксовані
export function updateStationSettings(
  id: number,
  settings: StationSettings,
): Promise<StationSettings> {
  return put(`/owner/stations/${id}/settings`, settings)
}

// Запити водіїв на станції з ручним підтвердженням
export function getRequests(): Promise<BookingRequest[]> {
  return get('/owner/requests')
}

export function answerRequest(id: number, approve: boolean): Promise<BookingRequest[]> {
  return post(`/owner/requests/${id}/${approve ? 'approve' : 'reject'}`)
}

export function getEarnings(): Promise<Earnings> {
  return get('/owner/earnings')
}

// Виводить увесь доступний залишок
export function requestPayout(): Promise<Earnings> {
  return post('/owner/payouts')
}
