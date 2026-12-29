// Бронювання водія
import { toDateKey } from '../utils/date'
import { buildSlots, findById, HOLD_MINUTES, toBooking, toIso } from './logic'
import { request, requireUser, type Database } from './storage'
import { ApiError, type Booking } from './types'

// Знаходить бронювання, але лише власне: чужого водій не побачить
function findOwn(db: Database, id: number) {
  const user = requireUser(db, 'driver')
  return findById(db.bookings.filter((b) => b.userId === user.id), id)
}

export function getMyBookings(): Promise<Booking[]> {
  return request((db) => {
    const user = requireUser(db, 'driver')
    return db.bookings
      .filter((b) => b.userId === user.id)
      .sort((a, b) => b.start.localeCompare(a.start))
      .map((b) => toBooking(db, b))
  })
}

export function getBooking(id: number): Promise<Booking> {
  return request((db) => toBooking(db, findOwn(db, id)))
}

// Крок 1: притримати слот на 5 хвилин
export function holdSlot(stationId: number, connectorId: number, start: string): Promise<Booking> {
  return request((db, now) => {
    const user = requireUser(db, 'driver')
    const station = findById(db.stations, stationId)
    findById(station.connectors, connectorId)

    // Водій тримає лише один слот: попередній непідтверджений звільняємо
    db.bookings = db.bookings.filter((b) => !(b.userId === user.id && b.status === 'pending'))

    const slot = buildSlots(db, station, connectorId, toDateKey(new Date(start)), now).find(
      (item) => item.start === start,
    )
    if (!slot?.free) throw new ApiError('slotTaken')

    const booking = {
      id: db.nextId++,
      userId: user.id,
      stationId,
      connectorId,
      start: slot.start,
      end: slot.end,
      status: 'pending' as const,
      expiresAt: toIso(now + HOLD_MINUTES * 60_000),
      pricePerKwh: station.pricePerKwh,
    }
    db.bookings.push(booking)
    return toBooking(db, booking)
  })
}

// Крок 2: підтвердити, поки не минуло 5 хвилин
export function confirmBooking(id: number): Promise<Booking> {
  return request((db) => {
    const user = requireUser(db, 'driver')
    const booking = db.bookings.find((b) => b.id === id && b.userId === user.id)
    // Прострочений слот уже прибрано з бази, тому його тут не буде
    if (booking?.status !== 'pending') throw new ApiError('holdExpired')
    booking.status = 'confirmed'
    booking.expiresAt = null
    return toBooking(db, booking)
  })
}

// Скасувати: бронювання зникає, слот знову вільний
export function cancelBooking(id: number): Promise<void> {
  return request((db) => {
    const booking = findOwn(db, id)
    const started = db.sessions.some((s) => s.bookingId === id)
    if (started || !['pending', 'confirmed'].includes(booking.status)) {
      throw new ApiError('invalidData')
    }
    db.bookings = db.bookings.filter((b) => b.id !== id)
  })
}
