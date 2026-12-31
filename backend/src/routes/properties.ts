// Об'єкти (житлові комплекси й бізнес-центри) з паркомісцями. Доступно всім, навіть без входу
import { Router } from 'express'
import { clock } from '../clock.js'
import { notFound } from '../errors.js'
import { findProperty, loadProperties, loadStations } from '../models.js'
import { slotsFor } from '../rules.js'
import { idParam, parse, propertiesQuery, propertySlotsQuery } from '../schemas.js'
import { maybeUser } from '../security.js'
import { propertyViews } from '../views.js'

export const propertyRoutes = Router()

propertyRoutes.get('/', async (req, res) => {
  const { city } = parse(propertiesQuery, req.query)
  const properties = city ? await loadProperties(null, 'p.city = @city', { city }) : await loadProperties(null)
  res.json(await propertyViews(null, properties, await maybeUser(req)))
})

propertyRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const property = await findProperty(null, id)
  if (!property) throw notFound()
  res.json((await propertyViews(null, [property], await maybeUser(req)))[0])
})

// Скільки портів об'єкта вільно в кожен проміжок дня. Там, де нуль, можна стати в чергу
propertyRoutes.get('/:id/slots', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const { date, connectorType } = parse(propertySlotsQuery, req.query)
  if (!(await findProperty(null, id))) throw notFound()
  const stations = (await loadStations(null, 's.property_id = @id', { id })).map((station) => ({
    ...station,
    connectors: station.connectors.filter((item) => !connectorType || item.type === connectorType),
  }))
  const user = await maybeUser(req)
  const ports = await slotsFor(null, stations, date, clock.now(), user?.id ?? null)

  const byStart = new Map<number, { start: Date; end: Date; freePorts: number }>()
  for (const slot of [...ports.values()].flat()) {
    const key = slot.start.getTime()
    const sum = byStart.get(key) ?? { start: slot.start, end: slot.end, freePorts: 0 }
    if (slot.free) sum.freePorts++
    byStart.set(key, sum)
  }
  res.json([...byStart.values()].sort((a, b) => a.start.getTime() - b.start.getTime()))
})
