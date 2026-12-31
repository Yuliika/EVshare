import type { ReactNode } from 'react'
import { useSeen } from '../utils/useSeen'

interface Props {
  as?: 'div' | 'li' | 'figure'
  order?: number // що більше, то пізніше з'явиться: елементи виходять по черзі
  className?: string
  children: ReactNode
}

// Вміст плавно з'являється, коли до нього докрутили. Стилі: .reveal у global.css
export function Reveal({ as = 'div', order = 0, className = '', children }: Props) {
  const { ref, seen } = useSeen<HTMLElement>()
  const Tag = as as 'div'
  return (
    <Tag
      ref={ref as React.RefObject<HTMLDivElement | null>}
      className={`reveal ${seen ? 'reveal--seen' : ''} ${className}`}
      style={{ transitionDelay: `${order * 90}ms` }}
    >
      {children}
    </Tag>
  )
}
