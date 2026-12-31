// Кабінет власника: станції, тарифи, виплати
import { del, get, post, put } from './client'
import type {
  BookingRequest,
  Earnings,
  OwnerStation,
  OwnerProperty,
  PropertyInput,
  PropertyRules,
  PropertyTariff,
  SpotInput,
  Station,
  StationSettings,
} from './types'

export function getMyStations(): Promise<OwnerStation[]> {
  return get('/owner/stations')
}

// ---------- Об'єкти ----------

export function getMyProperties(): Promise<OwnerProperty[]> {
  return get('/owner/properties')
}

export function createProperty(input: PropertyInput): Promise<OwnerProperty> {
  return post('/owner/properties', input)
}

export function updateProperty(id: number, rules: PropertyRules): Promise<OwnerProperty> {
  return put(`/owner/properties/${id}`, rules)
}

// Одна ціна й пільговий час для всіх місць об'єкта
export function updatePropertyTariff(id: number, tariff: PropertyTariff): Promise<OwnerProperty> {
  return put(`/owner/properties/${id}/tariff`, tariff)
}

export function addMember(id: number, email: string): Promise<OwnerProperty> {
  return post(`/owner/properties/${id}/members`, { email })
}

export function removeMember(id: number, userId: number): Promise<OwnerProperty> {
  return del(`/owner/properties/${id}/members/${userId}`)
}

// Закриває сесію авто, яке вже зарядилося, але не поїхало
export function releaseSpot(stationId: number, connectorId: number): Promise<OwnerProperty> {
  return post(`/owner/properties/stations/${stationId}/release`, { connectorId })
}

// ---------- Паркомісця ----------

export function createSpot(input: SpotInput): Promise<Station> {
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
