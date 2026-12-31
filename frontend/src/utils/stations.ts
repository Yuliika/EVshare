import type { AdminStation, Connector } from '../api'

// Усе, що має порти: одне паркомісце або цілий об'єкт
interface WithPorts {
  connectors: Connector[]
}

// Усі порти об'єкта одним списком
export const propertyPorts = (property: { stations: WithPorts[] }): WithPorts => ({
  connectors: property.stations.flatMap((station) => station.connectors),
})

// Скільки портів зараз вільно
export function countFree(station: WithPorts) {
  return station.connectors.filter((connector) => connector.status === 'free').length
}

export type StationState = 'free' | 'busy' | 'fault' | 'closed'

// Загальний стан одним словом
export function stationState(station: WithPorts): StationState {
  if (countFree(station) > 0) return 'free'
  if (station.connectors.every((c) => c.status === 'fault')) return 'fault'
  if (station.connectors.every((c) => c.status === 'fault' || c.status === 'closed')) return 'closed'
  return 'busy'
}

// Для адміністратора: місця, зібрані за об'єктами, з підсумками. Найбільший дохід угорі
export function groupByProperty(stations: AdminStation[]) {
  const groups = new Map<number, AdminStation[]>()
  for (const station of stations) {
    groups.set(station.property.id, [...(groups.get(station.property.id) ?? []), station])
  }
  return [...groups.values()]
    .map((spots) => ({
      ...spots[0].property,
      stations: spots,
      sessionCount: spots.reduce((sum, spot) => sum + spot.sessionCount, 0),
      revenue: spots.reduce((sum, spot) => sum + spot.revenue, 0),
    }))
    .sort((a, b) => b.revenue - a.revenue)
}
