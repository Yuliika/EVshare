// Станції та їхні слоти. Доступно всім, навіть без входу
import { Router } from 'express'
import { clock } from '../clock.js'
import { one } from '../db.js'
import { notFound } from '../errors.js'
import { connectorOf, findStation, loadStations } from '../models.js'
import { buildSlots } from '../rules.js'
import { idParam, parse, slotsQuery, stationsQuery } from '../schemas.js'
import { maybeUser } from '../security.js'
import { stationViews } from '../views.js'

export const stationRoutes = Router()

// Усі станції або лише ті, що відповідають фільтрам
stationRoutes.get('/', async (req, res) => {
  const { city, connectorType, minPower, maxPrice, freeOnly } = parse(stationsQuery, req.query)
  const stations = city ? await loadStations(null, 's.city = @city', { city }) : await loadStations(null)
  const views = await stationViews(null, stations)
  res.json(
    views.filter(
      (station) =>
        (maxPrice === undefined || station.pricePerKwh <= maxPrice) &&
        // Усі умови має виконувати один і той самий конектор
        station.connectors.some(
          (connector) =>
            (!connectorType || connector.type === connectorType) &&
            connector.powerKw >= minPower &&
            (!freeOnly || connector.status === 'free'),
        ),
    ),
  )
})

// Лічильники для головної сторінки.
// Має стояти вище за /:id, інакше слово stats сприймалося б як номер станції
stationRoutes.get('/stats', async (_req, res) => {
  res.json(
    await one(
      null,
      `SELECT COUNT(*) AS stations, COUNT(DISTINCT city) AS cities,
         (SELECT COUNT(*) FROM charging_sessions WHERE status = 'completed') AS sessions
       FROM charging_stations`,
    ),
  )
})

stationRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const station = await findStation(null, id)
  if (!station) throw notFound()
  res.json((await stationViews(null, [station]))[0])
})

stationRoutes.get('/:id/slots', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const { connectorId, date } = parse(slotsQuery, req.query)
  const station = await findStation(null, id)
  if (!station || !connectorOf(station, connectorId)) throw notFound()
  // Порт, запропонований водієві з черги, для нього вільний, а для інших зайнятий
  const user = await maybeUser(req)
  res.json(await buildSlots(null, station, connectorId, date, clock.now(), user?.id ?? null))
})
