import { Link } from 'react-router'
import type { ConnectorType, Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { countFree, stationState } from '../utils/stations'
import { useFormat } from '../utils/useFormat'
import { ConnectorIcon } from './ConnectorIcon'
import { StationArt } from './StationArt'
import styles from './StationCard.module.css'

interface Props {
  station: Station
  distance?: string // готовий текст, наприклад «1,2 км від вас»
  // На мапі натискання вибирає станцію, а не відкриває її сторінку
  selected?: boolean
  onSelect?: () => void
}

// Картка станції: малюнок, стан, ціна, потужність, конектори й відстань
export function StationCard({ station, distance, selected = false, onSelect }: Props) {
  const { t, local } = useSettings()
  const format = useFormat()
  const state = stationState(station)
  const maxPower = Math.max(...station.connectors.map((connector) => connector.powerKw))
  const types = [...new Set(station.connectors.map((connector) => connector.type))]

  const stateText = {
    free: `${t.station.free} ${countFree(station)} ${t.station.of} ${station.connectors.length}`,
    busy: t.map.busy,
    fault: t.station.status.fault,
    closed: t.station.status.closed,
  }[state]

  return (
    <article className={`card ${styles.card} ${selected ? styles.selected : ''}`}>
      <div className={styles.photo}>
        <StationArt id={station.id} />
        <span className={`${styles.state} ${styles[state]}`}>{stateText}</span>
      </div>

      <div className={styles.body}>
        <h3>
          {onSelect ? (
            <button type="button" className={styles.name} aria-pressed={selected} onClick={onSelect}>
              {local(station.name)}
            </button>
          ) : (
            <Link to={`/stations/${station.id}`} className={styles.name}>
              {local(station.name)}
            </Link>
          )}
        </h3>
        <p className={`muted ${styles.address}`}>{local(station.address)}</p>

        <p className={styles.facts}>
          <span>
            <strong>{format.price(station.pricePerKwh)}</strong> {t.station.perKwh}
          </span>
          <span>
            {t.map.upTo}{' '}
            <strong>
              {format.price(maxPower)} {t.station.kw}
            </strong>
          </span>
          {distance && <span>{distance}</span>}
        </p>

        <div className={styles.bottom}>
          <ul className={styles.types} aria-label={t.stationPage.connectors}>
            {types.map((type) => (
              <TypeChip key={type} type={type} station={station} />
            ))}
          </ul>
          {onSelect && (
            <Link
              to={`/stations/${station.id}`}
              className={`button ${styles.open}`}
              aria-label={`${t.home.openStation}: ${local(station.name)}`}
            >
              {t.home.openStation}
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}

// Тип конектора: малюнок, назва й скільки таких вільно
function TypeChip({ type, station }: { type: ConnectorType; station: Station }) {
  const { t } = useSettings()
  const same = station.connectors.filter((connector) => connector.type === type)
  const free = same.filter((connector) => connector.status === 'free').length

  return (
    <li className={free ? styles.typeFree : ''}>
      <ConnectorIcon type={type} />
      <bdi>{type}</bdi>
      <span aria-hidden="true" dir="ltr">
        {free}/{same.length}
      </span>
      <span className="visually-hidden">
        {t.station.free} {free} {t.station.of} {same.length}
      </span>
    </li>
  )
}
