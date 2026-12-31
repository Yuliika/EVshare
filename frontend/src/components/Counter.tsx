import { useEffect, useState } from 'react'
import { useFormat } from '../utils/useFormat'
import { useSeen } from '../utils/useSeen'

const DURATION_MS = 1400

// Число, що «набігає» від нуля, коли з'являється на екрані
export function Counter({ value }: { value: number }) {
  const format = useFormat()
  const { ref, seen } = useSeen<HTMLSpanElement>()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (!seen) return
    // Хто вимкнув анімації в системі, одразу бачить результат
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value)
    const started = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - started) / DURATION_MS))
      setShown(Math.round(value * (1 - (1 - part) ** 3))) // наприкінці сповільнюється
      if (part < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [seen, value])

  return (
    <span ref={ref}>
      <span aria-hidden="true">{format.number(shown)}</span>
      {/* Програма читання з екрана прочитає одразу кінцеве число */}
      <span className="visually-hidden">{format.number(value)}</span>
    </span>
  )
}
