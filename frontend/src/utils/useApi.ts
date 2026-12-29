import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, type ErrorCode } from '../api'

export function errorCode(error: unknown): ErrorCode {
  if (error instanceof ApiError) return error.code
  console.error(error)
  return 'unknown'
}

// Завантажує дані для сторінки:
//   const { data, error, reload } = useApi(() => api.getStations(), [])
// deps — від чого залежить запит: коли щось із них зміниться, дані завантажаться знову.
// refreshMs — як часто тихо оновлювати дані (не обов'язково)
export function useApi<T>(load: () => Promise<T>, deps: unknown[], refreshMs?: number) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ErrorCode | null>(null)
  const lastRequest = useRef(0)
  const loadRef = useRef(load)
  loadRef.current = load

  const reload = useCallback(async () => {
    // Відповідь на старий запит ігноруємо, якщо вже надіслано новий
    const id = ++lastRequest.current
    try {
      const result = await loadRef.current()
      if (id !== lastRequest.current) return
      setData(result)
      setError(null)
    } catch (reason) {
      if (id === lastRequest.current) setError(errorCode(reason))
    }
  }, [])

  useEffect(() => {
    setData(null)
    setError(null)
    reload()
    const timer = refreshMs ? setInterval(reload, refreshMs) : undefined
    return () => {
      clearInterval(timer)
      lastRequest.current++
    }
  }, deps)

  return { data, error, reload }
}

// Для кнопок: виконує дію, блокує кнопку на час запиту й запам'ятовує помилку
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ErrorCode | null>(null)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (reason) {
      setError(errorCode(reason))
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, run }
}
