// Панель адміністратора
import { toDateKey } from '../utils/date'
import { findById, round2, stationTotals, toIso, toPlace, toStation } from './logic'
import { request, requireUser } from './storage'
import type { AdminOverview, DayStat } from './types'

const DAYS = 14

export function getAdminOverview(): Promise<AdminOverview> {
  return request((db, now) => {
    requireUser(db, 'admin')

    // Порожні дні теж потрібні, щоб на графіку не було пропусків
    const days: DayStat[] = Array.from({ length: DAYS }, (_, index) => {
      const date = new Date(now)
      date.setDate(date.getDate() - (DAYS - 1 - index))
      return { date: toDateKey(date), energyKwh: 0, revenue: 0, sessions: 0 }
    })
    for (const session of db.sessions.filter((s) => !s.active)) {
      const day = days.find((d) => d.date === toDateKey(new Date(session.startedAt)))
      if (!day) continue
      day.energyKwh = round2(day.energyKwh + session.energyKwh)
      day.revenue = round2(day.revenue + session.cost)
      day.sessions++
    }

    return {
      days,
      userCount: db.users.length,
      stations: db.stations.map((station) => ({
        ...toStation(db, station, now),
        ...stationTotals(db, station.id),
        ownerName: findById(db.users, station.ownerId).name,
      })),
      incidents: db.incidents
        .map(({ stationId, connectorId, ...incident }) => ({
          ...incident,
          ...toPlace(db, stationId, connectorId),
        }))
        // Спочатку неусунені, потім нові
        .sort(
          (a, b) =>
            Number(Boolean(a.resolvedAt)) - Number(Boolean(b.resolvedAt)) ||
            b.openedAt.localeCompare(a.openedAt),
        ),
    }
  })
}

// Позначає аварію усуненою: конектор знову працює
export function resolveIncident(id: number): Promise<void> {
  return request((db, now) => {
    requireUser(db, 'admin')
    findById(db.incidents, id).resolvedAt ??= toIso(now)
  })
}
