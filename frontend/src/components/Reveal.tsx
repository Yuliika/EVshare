import type { ReactNode } from 'react'
import { useSeen } from '../utils/useSeen'

interface Props {
  as?: 'div' | 'li' | 'figure'
  order?: number // що більше, то пізніше з'явиться: елементи виходять по черзі
  className?: string
  children: ReactNode
}

// Вміст плавно з'являється, коли до нього докрутили.
// Хто вимкнув анімації в системі (motion-safe), бачить усе одразу
export function Reveal({ as = 'div', order = 0, className = '', children }: Props) {
  const { ref, seen } = useSeen<HTMLElement>()
  const Tag = as as 'div'
  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement | null>}
      className={`transition-[opacity,translate] duration-500 ease-out ${seen ? '' : 'motion-safe:translate-y-6 motion-safe:opacity-0'} ${className}`}
      style={{ transitionDelay: `${order * 90}ms` }}
    >
      {children}
    </Tag>
  )
}
