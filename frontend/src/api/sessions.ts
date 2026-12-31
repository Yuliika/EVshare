// Зарядка: почати, стежити, зупинити
import { get, post } from './client'
import type { Session } from './types'

export function getMySessions(): Promise<Session[]> {
  return get('/sessions/my')
}

export function startSession(bookingId: number): Promise<Session> {
  return post('/sessions', { bookingId })
}

// Водій забирає авто: зупиняються і зарядка, і плата за простій
export function stopSession(id: number): Promise<Session> {
  return post(`/sessions/${id}/stop`)
}

// Оплатити вручну: тим способом, який вибрано в налаштуваннях
export function paySession(id: number): Promise<Session> {
  return post(`/sessions/${id}/pay`)
}

// Стежить за зарядкою: щосекунди питає сервер і передає свіжі дані в onUpdate.
// Повертає функцію, яка припиняє стеження
export function watchSession(
  id: number,
  onUpdate: (session: Session) => void,
  onError: (error: unknown) => void,
): () => void {
  let stopped = false

  async function tick() {
    if (stopped) return
    try {
      const session = await get<Session>(`/sessions/${id}`)
      if (stopped) return
      onUpdate(session)
      if (session.active) setTimeout(tick, 1000)
    } catch (error) {
      if (!stopped) onError(error)
    }
  }

  tick()
  return () => {
    stopped = true
  }
}
