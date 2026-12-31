import { useEffect, useState } from 'react'
import type { Point } from './cities'

type Status = 'idle' | 'loading' | 'denied' | 'unavailable'

// Пам'ятаємо місце, доки відкрито вкладку: головна й мапа не питають двічі.
// На сервер його не надсилаємо
let known: Point | null = null

// Де зараз людина. Браузер питає дозволу, лише коли натиснули кнопку (locate).
// Якщо дозвіл уже давали раніше, місце визначається само
export function useMyLocation() {
  const [point, setPoint] = useState(known)
  const [status, setStatus] = useState<Status>('idle')

  // onFound — що зробити, коли місце стало відомим
  function locate(onFound?: () => void) {
    if (!('geolocation' in navigator)) return setStatus('unavailable')
    setStatus('loading')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        known = { lat: coords.latitude, lng: coords.longitude }
        setPoint(known)
        setStatus('idle')
        onFound?.()
      },
      (error) => setStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    )
  }

  useEffect(() => {
    if (known) return
    let closed = false
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((permission) => {
        if (!closed && permission.state === 'granted') locate()
      })
      .catch(() => {}) // старий браузер: лишається кнопка
    return () => {
      closed = true
    }
  }, [])

  return { point, status, locate }
}
