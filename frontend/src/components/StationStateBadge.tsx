import type { Connector } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { countFree, stationState } from '../utils/stations'
import { StatusBadge } from './StatusBadge'

// Коли порт один, показуємо його точний стан: «Заряджається», «Зайнято»…
const PORT_TONE = {
  free: 'ok',
  charging: 'warn',
  occupied: 'danger',
  reserved: 'warn',
  fault: 'muted',
  closed: 'muted',
} as const

const TONE = { free: 'ok', busy: 'danger', fault: 'muted', closed: 'muted' } as const

// Стан місця або цілого об'єкта одним рядком: «Є вільні, 2 з 3»
export function StationStateBadge({ station }: { station: { connectors: Connector[] } }) {
  const { t } = useSettings()
  const [first, ...others] = station.connectors
  if (first && !others.length) {
    return <StatusBadge tone={PORT_TONE[first.status]}>{t.station.status[first.status]}</StatusBadge>
  }

  const state = stationState(station)
  return (
    <StatusBadge tone={TONE[state]}>
      {t.admin.state[state]}
      {state === 'free' && `, ${countFree(station)} ${t.station.of} ${station.connectors.length}`}
    </StatusBadge>
  )
}
