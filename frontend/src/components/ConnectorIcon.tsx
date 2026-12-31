import type { ConnectorType } from '../api'

// Контакти кожного роз'єму: [x, y, радіус] на полі 24×24
const PINS: Record<ConnectorType, [number, number, number][]> = {
  'Type 1': [[8.6, 9.6, 1.7], [15.4, 9.6, 1.7], [12, 15.6, 1.5], [7.9, 14.3, 1], [16.1, 14.3, 1]],
  'Type 2': [
    [9.4, 8.6, 1], [14.6, 8.6, 1],
    [7.4, 12.4, 1.45], [12, 12.4, 1.45], [16.6, 12.4, 1.45],
    [9.6, 16.4, 1.45], [14.4, 16.4, 1.45],
  ],
  CCS2: [[8.6, 6, 1.1], [12, 6, 1.1], [15.4, 6, 1.1], [10, 9.3, 1.1], [14, 9.3, 1.1], [8.4, 17.3, 2.1], [15.6, 17.3, 2.1]],
  CHAdeMO: [[7.6, 12, 2.3], [16.4, 12, 2.3], [12, 7, 1.4], [12, 17, 1.4]],
  'GB/T': [[8, 9.4, 1.9], [16, 9.4, 1.9], [12, 6.6, 0.9], [12, 12.4, 1.2], [8.8, 15.8, 0.9], [12, 17.4, 0.9], [15.2, 15.8, 0.9]],
}

// Обрис корпусу
const CIRCLE = 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19z'
const OUTLINE: Record<ConnectorType, string> = {
  'Type 1': CIRCLE,
  'Type 2': 'M6 4.5h12a9.5 9.5 0 1 1-12 0z',
  CCS2: 'M7.2 2h9.6a6 6 0 0 1 .7 10.2q3.5.6 3.5 4.6v.7a4.5 4.5 0 0 1-4.5 4.5h-9A4.5 4.5 0 0 1 3 17.5v-.7q0-4 3.5-4.6A6 6 0 0 1 7.2 2z',
  CHAdeMO: CIRCLE,
  'GB/T': CIRCLE,
}

// Малюнок роз'єму. Поруч завжди є його назва
export function ConnectorIcon({ type, size = 22 }: { type: ConnectorType; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: 'none' }}>
      <path d={OUTLINE[type]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      {PINS[type].map(([x, y, r]) => (
        <circle key={`${x} ${y}`} cx={x} cy={y} r={r} fill="currentColor" />
      ))}
    </svg>
  )
}
