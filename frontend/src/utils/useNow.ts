import { useEffect, useState } from 'react'

// Поточний час, який оновлюється щосекунди. Потрібен для таймерів
export function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}
