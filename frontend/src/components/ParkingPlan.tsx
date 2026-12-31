import { Link } from 'react-router'
import type { Connector, Station } from '../api'
import { useSettings } from '../settings/SettingsContext'

// Схема паркінгу: два ряди місць і проїзд між ними. На телефоні проїзд іде згори вниз.
// Стан завжди написано словом, колір лише допомагає
export function ParkingPlan({ stations }: { stations: Station[] }) {
  const { t } = useSettings()
  const spots = stations.flatMap((station) =>
    station.connectors.map((connector) => ({ station, connector })),
  )
  const half = Math.ceil(spots.length / 2)
  const rows = [spots.slice(0, half), spots.slice(half)].filter((row) => row.length)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_2.25rem_minmax(0,1fr)] gap-3 sm:grid-cols-1">
      {rows.map((row, index) => [
        index === 1 && (
          <p key="road" className="flex flex-col items-center gap-4 rounded-lg bg-line py-4 text-sm text-muted before:flex-1 before:border-s-2 before:border-dashed before:border-control after:flex-1 after:border-s-2 after:border-dashed after:border-control sm:flex-row sm:px-4 sm:py-2 sm:before:border-s-0 sm:before:border-t-2 sm:after:border-s-0 sm:after:border-t-2">
            <span className="max-sm:[writing-mode:vertical-rl]">{t.property.driveway}</span>
          </p>
        ),
        <ul key={index} className="grid grid-cols-1 content-start gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))]">
          {row.map(({ station, connector }) => (
            <li key={`${station.id}-${connector.id}`}>
              <Spot
                station={station}
                connector={connector}
                edge={
                  index === 0
                    ? 'sm:rounded-b-none sm:border-b-transparent'
                    : 'sm:rounded-t-none sm:border-t-transparent'
                }
              />
            </li>
          ))}
        </ul>,
      ])}
    </div>
  )
}

// Кольори місця за станом: тло, авто й напис
const FREE = { spot: 'bg-ok/12 hover:bg-ok/24', car: 'fill-ok', word: 'text-ok-text' }
const CHARGING = { spot: 'bg-accent-2/12 hover:bg-accent-2/24', car: 'fill-accent-2', word: 'text-link' }
const OCCUPIED = { spot: 'bg-danger/12 hover:bg-danger/24', car: 'fill-danger', word: 'text-danger-text' }
const RESERVED = { spot: 'bg-warn/12 hover:bg-warn/24', car: 'fill-warn', word: 'text-warn-text' }
const OFF = { spot: 'bg-control/12 hover:bg-control/24', car: 'fill-control', word: 'text-muted' }
const TONES = {
  free: FREE,
  charging: CHARGING,
  occupied: OCCUPIED,
  reserved: RESERVED,
  closed: OFF,
  fault: OFF,
}

interface SpotProps {
  station: Station
  connector: Connector
  edge: string // з боку проїзду місце не має межі
}

function Spot({ station, connector, edge }: SpotProps) {
  const { t } = useSettings()
  const { status } = connector
  const tone = TONES[status]
  return (
    <Link
      to={`/stations/${station.id}`}
      className={`grid h-full justify-items-center rounded-control border-2 border-control px-2 pt-2.5 pb-3 text-center text-ink no-underline ${edge} ${tone.spot}`}
      title={station.chargingOnly ? t.property.chargingOnly : undefined}
    >
      <span className="text-2xl font-bold">
        <span className="sr-only">{t.property.spot} </span>
        {station.spotNumber}
      </span>
      {/* Місце завжди однакової висоти: авто є або порожньо */}
      <svg viewBox="0 0 48 30" className={`w-13.5 ${tone.car}`} aria-hidden="true">
        {(status === 'charging' || status === 'occupied') && (
          <>
            <path d="M5 21v-6l5-2 5-7h16l7 7 5 2v6h-5a4 4 0 0 1-8 0H18a4 4 0 0 1-8 0z" />
            {status === 'charging' && <path className="fill-card" d="M25 7l-6 8h5l-1 5 6-8h-5z" />}
          </>
        )}
      </svg>
      <strong className={`text-md ${tone.word}`}>{t.station.status[status]}</strong>
      <span className="text-sm text-muted">
        <bdi>{connector.type}</bdi>, {connector.powerKw} {t.station.kw}
      </span>
    </Link>
  )
}
