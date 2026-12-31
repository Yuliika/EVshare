import { useEffect, useRef, useState } from 'react'

// Повертає ref і seen: true, щойно елемент з'явився на екрані під час прокручування
export function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setSeen(true)
        observer.disconnect() // анімація потрібна лише раз
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])

  return { ref, seen }
}
