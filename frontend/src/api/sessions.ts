// Зарядка: почати, стежити, зупинити
import { connectorStatus, findById, finishSession, toBooking, toIso, toSession } from './logic'
import { request, requireUser, type Database } from './storage'
import { ApiError, type Session } from './types'

function findOwn(db: Database, id: number) {
  const user = requireUser(db, 'driver')
  return findById(db.sessions.filter((s) => s.userId === user.id), id)
}

export function getMySessions(): Promise<Session[]> {
  return request((db, now) => {
    const user = requireUser(db, 'driver')
    return db.sessions
      .filter((s) => s.userId === user.id)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((s) => toSession(db, s, now))
  })
}

export function startSession(bookingId: number): Promise<Session> {
  return request((db, now) => {
    const user = requireUser(db, 'driver')
    const booking = findById(db.bookings.filter((b) => b.userId === user.id), bookingId)
    if (booking.status !== 'confirmed') throw new ApiError('invalidData')
    if (db.sessions.some((s) => s.active && s.userId === user.id)) {
      throw new ApiError('alreadyCharging')
    }
    if (now < Date.parse(toBooking(db, booking).canStartFrom)) throw new ApiError('tooEarly')

    const station = findById(db.stations, booking.stationId)
    if (connectorStatus(db, station, booking.connectorId, now, booking.id) !== 'free') {
      throw new ApiError('connectorBusy')
    }

    const id = db.nextId++
    const startPercent = 18 + (id % 15) // нібито стільки заряду показало авто
    const session = {
      id,
      userId: user.id,
      bookingId,
      stationId: station.id,
      connectorId: booking.connectorId,
      startedAt: toIso(now),
      active: true,
      startPercent,
      batteryKwh: user.batteryKwh,
      pricePerKwh: booking.pricePerKwh,
      percent: startPercent,
      energyKwh: 0,
      minutes: 0,
      cost: 0,
    }
    db.sessions.push(session)
    return toSession(db, session, now)
  })
}

export function stopSession(id: number): Promise<Session> {
  return request((db, now) => {
    const session = findOwn(db, id)
    if (session.active) finishSession(db, session, now)
    return toSession(db, session, now)
  })
}

// Стежить за зарядкою: щосекунди передає свіжі дані в onUpdate.
// Повертає функцію, яка припиняє стеження.
// На етапі 3 тут зручно буде використати WebSocket
export function watchSession(
  id: number,
  onUpdate: (session: Session) => void,
  onError: (error: unknown) => void,
): () => void {
  let stopped = false

  async function tick() {
    if (stopped) return
    try {
      const session = await request((db, now) => toSession(db, findOwn(db, id), now))
      if (stopped) return
      onUpdate(session)
      if (session.active) setTimeout(tick, 880) // разом із паузою запиту — близько секунди
    } catch (error) {
      if (!stopped) onError(error)
    }
  }

  tick()
  return () => {
    stopped = true
  }
}
