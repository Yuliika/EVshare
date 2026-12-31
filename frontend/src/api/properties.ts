// Об'єкти з паркомісцями. Доступно всім, навіть без входу
import { get } from './client'
import type { ConnectorType, Property, PropertySlot } from './types'

export function getProperties(): Promise<Property[]> {
  return get('/properties')
}

export function getProperty(id: number): Promise<Property> {
  return get(`/properties/${id}`)
}

// date — день у вигляді "2027-01-15"; порожній type означає «будь-який порт»
export function getPropertySlots(id: number, date: string, type: ConnectorType | ''): Promise<PropertySlot[]> {
  const query = new URLSearchParams({ date })
  if (type) query.set('connectorType', type)
  return get(`/properties/${id}/slots?${query}`)
}
