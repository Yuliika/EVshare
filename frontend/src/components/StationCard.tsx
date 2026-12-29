import { Link } from 'react-router'
import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import { ConnectorList } from './ConnectorList'
import styles from './StationCard.module.css'

// Картка станції: назва, адреса, ціна й конектори
export function StationCard({ station }: { station: Station }) {
  const { t, language } = useSettings()
  const format = useFormat()

  return (
    <article className={`card ${styles.card}`}>
      <div className={styles.top}>
        <div>
          <h3>
            <Link to={`/stations/${station.id}`} className={styles.name}>
              {station.name[language]}
            </Link>
          </h3>
          <p className="muted">{station.address[language]}</p>
        </div>
        <p className={styles.price}>
          <strong>{format.price(station.pricePerKwh)}</strong> {t.station.perKwh}
        </p>
      </div>
      <ConnectorList connectors={station.connectors} />
    </article>
  )
}
