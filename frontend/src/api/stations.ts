// Станції та їхні вільні слоти. Доступно всім, навіть без входу
import { get } from './client'
import type { PublicStats, Slot, Station } from './types'

export function getStations(): Promise<Station[]> {
  return get('/stations')
}

export function getStats(): Promise<PublicStats> {
  return get('/stations/stats')
}

export function getStation(id: number): Promise<Station> {
  return get(`/stations/${id}`)
}

// date — день у вигляді "2027-01-15"
export function getSlots(stationId: number, connectorId: number, date: string): Promise<Slot[]> {
  return get(`/stations/${stationId}/slots?connectorId=${connectorId}&date=${date}`)
}
