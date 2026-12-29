import type { Station } from '../api'

// Скільки конекторів станції зараз вільно
export function countFree(station: Station) {
  return station.connectors.filter((connector) => connector.status === 'free').length
}

export type StationState = 'free' | 'busy' | 'fault' | 'closed'

// Загальний стан станції одним словом
export function stationState(station: Station): StationState {
  if (countFree(station) > 0) return 'free'
  if (station.connectors.every((c) => c.status === 'fault')) return 'fault'
  if (station.connectors.every((c) => c.status === 'fault' || c.status === 'closed')) return 'closed'
  return 'busy'
}
