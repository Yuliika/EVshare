import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { countFree, stationState } from '../utils/stations'
import { StatusBadge } from './StatusBadge'

const TONE = { free: 'ok', busy: 'danger', fault: 'muted', closed: 'muted' } as const

// Стан станції одним рядком: «Є вільні, 2 з 3»
export function StationStateBadge({ station }: { station: Station }) {
  const { t } = useSettings()
  const state = stationState(station)
  return (
    <StatusBadge tone={TONE[state]}>
      {t.admin.state[state]}
      {state === 'free' && `, ${countFree(station)} ${t.station.of} ${station.connectors.length}`}
    </StatusBadge>
  )
}
