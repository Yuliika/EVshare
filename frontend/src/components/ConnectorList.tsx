import type { Connector } from '../data/stations'
import { useSettings } from '../settings/SettingsContext'
import styles from './ConnectorList.module.css'

// Перелік конекторів станції: тип, потужність і стан.
// Стан завжди підписаний словом, щоб не покладатися лише на колір
export function ConnectorList({ connectors }: { connectors: Connector[] }) {
  const { t } = useSettings()

  return (
    <ul className={styles.list}>
      {connectors.map((connector) => (
        <li key={connector.id} className={styles.item}>
          <span>
            {connector.type}{' '}
            <span className="muted">
              {connector.powerKw} {t.station.kw}
            </span>
          </span>
          <span className={`${styles.status} ${styles[connector.status]}`}>
            {t.station.status[connector.status]}
          </span>
        </li>
      ))}
    </ul>
  )
}
