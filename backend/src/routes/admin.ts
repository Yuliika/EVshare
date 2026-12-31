// Панель адміністратора: станції, аварії, числа для графіків
import { Router } from 'express'
import { round2 } from '../charging.js'
import { addDays, addMinutes, clock, toLocal } from '../clock.js'
import { lock, one, query, transaction, update } from '../db.js'
import { notFound } from '../errors.js'
import { loadStations, stationMap, type EventLog, type Station } from '../models.js'
import { log } from '../rules.js'
import { idParam, parse } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { placeView, stationTotals, stationViews } from '../views.js'

const STATS_DAYS = 14

export const adminRoutes = Router()
adminRoutes.use(auth('admin'))

const incidentView = (event: EventLog, stations: Map<number, Station>) => ({
  ...placeView(stations.get(event.station_id!)!, event.connector_number!),
  id: event.id,
  code: event.code,
  openedAt: event.created_at,
  resolvedAt: event.resolved_at,
})

adminRoutes.get('/stations', async (_req, res) => {
  const owners = await query<{ id: number; name: string }>(null, `SELECT id, name FROM users WHERE role = 'owner'`)
  const names = new Map(owners.map((owner) => [owner.id, owner.name]))
  const totals = await stationTotals(null)
  const views = await stationViews(null, await loadStations(null))
  res.json(views.map((view) => ({ ...view, ...totals(view.id), ownerName: names.get(view.ownerId) })))
})

adminRoutes.get('/incidents', async (_req, res) => {
  const events = await query<EventLog>(
    null,
    // Спочатку неусунені, потім нові
    `SELECT * FROM event_logs WHERE event_type = 'incident'
     ORDER BY CASE WHEN resolved_at IS NULL THEN 0 ELSE 1 END, created_at DESC`,
  )
  const stations = await stationMap(null, events.map((event) => event.station_id))
  res.json(events.map((event) => incidentView(event, stations)))
})

// Позначає аварію усуненою: конектор знову працює
adminRoutes.post('/incidents/:id/resolve', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const event = await transaction(async (tx) => {
    const found = await lock<EventLog>(tx, 'event_logs', id)
    if (!found || found.event_type !== 'incident') throw notFound()
    if (found.resolved_at) return found
    const resolved_at = clock.now()
    await update(tx, 'event_logs', id, { resolved_at })
    await log(tx, 'incident_resolved', {
      user_id: currentUser(res).id,
      station_id: found.station_id,
      connector_number: found.connector_number,
    })
    return { ...found, resolved_at }
  })
  res.json(incidentView(event, await stationMap(null, [event.station_id])))
})

// Енергія та дохід за останні 14 днів
adminRoutes.get('/stats', async (_req, res) => {
  const now = clock.now()
  const today = toLocal(now).day
  // Порожні дні теж потрібні, щоб на графіку не було пропусків
  const days = Array.from({ length: STATS_DAYS }, (_, index) => ({
    date: addDays(today, index - STATS_DAYS + 1),
    energyKwh: 0,
    revenue: 0,
    sessions: 0,
  }))
  const rows = await query<{ started_at: Date; energy_kwh: number; total_cost: number }>(
    null,
    `SELECT started_at, energy_kwh, total_cost FROM charging_sessions
     WHERE status = 'completed' AND started_at >= @from`,
    { from: addMinutes(now, -(STATS_DAYS + 1) * 1440) },
  )
  for (const row of rows) {
    const day = days.find((item) => item.date === toLocal(row.started_at).day)
    if (!day) continue
    day.energyKwh = round2(day.energyKwh + row.energy_kwh)
    day.revenue = round2(day.revenue + row.total_cost)
    day.sessions++
  }
  const users = await one<{ count: number }>(null, 'SELECT COUNT(*) AS [count] FROM users')
  res.json({ userCount: users!.count, days })
})
