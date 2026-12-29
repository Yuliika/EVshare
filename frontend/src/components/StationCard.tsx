import { Link } from 'react-router'
import type { Station } from '../data/stations'
import { useSettings } from '../settings/SettingsContext'
import { ConnectorList } from './ConnectorList'
import styles from './StationCard.module.css'

// Картка станції: назва, адреса, ціна й конектори
export function StationCard({ station }: { station: Station }) {
  const { t, language } = useSettings()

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
          <strong>{station.pricePerKwh.toLocaleString(language)}</strong> {t.station.perKwh}
        </p>
      </div>
      <ConnectorList connectors={station.connectors} />
    </article>
  )
}
