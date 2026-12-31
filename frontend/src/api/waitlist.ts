// Черга водія. Кожен запит повертає оновлений список його черг
import { del, get, post } from './client'
import type { ConnectorType, QueueEntry } from './types'

export function getMyQueue(): Promise<QueueEntry[]> {
  return get('/waitlist/my')
}

export function joinQueue(
  propertyId: number,
  start: string,
  connectorType: ConnectorType | null,
): Promise<QueueEntry[]> {
  return post('/waitlist', { propertyId, start, connectorType })
}

export function leaveQueue(id: number): Promise<QueueEntry[]> {
  return del(`/waitlist/${id}`)
}
