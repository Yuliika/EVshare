import type { ReactNode } from 'react'

export type Tone = 'ok' | 'warn' | 'danger' | 'muted'

// Кружечок і підпис стану. Слово обов'язкове: самого кольору для розуміння замало
export function StatusBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}
