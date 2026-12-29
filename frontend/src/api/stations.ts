// Станції та їхні вільні слоти. Доступно всім, навіть без входу
import { buildSlots, findById, toStation } from './logic'
import { request } from './storage'
import type { Slot, Station } from './types'

export function getStations(): Promise<Station[]> {
  return request((db, now) => db.stations.map((station) => toStation(db, station, now)))
}

export function getStation(id: number): Promise<Station> {
  return request((db, now) => toStation(db, findById(db.stations, id), now))
}

// date — день у вигляді "2027-01-15"
export function getSlots(stationId: number, connectorId: number, date: string): Promise<Slot[]> {
  return request((db, now) =>
    buildSlots(db, findById(db.stations, stationId), connectorId, date, now),
  )
}
