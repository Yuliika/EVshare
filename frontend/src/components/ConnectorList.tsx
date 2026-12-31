import type { Connector } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { ConnectorIcon } from './ConnectorIcon'
import styles from './ConnectorList.module.css'

// Перелік конекторів станції: тип, потужність і стан.
// Стан завжди підписаний словом, щоб не покладатися лише на колір
export function ConnectorList({ connectors }: { connectors: Connector[] }) {
  const { t } = useSettings()

  return (
    <ul>
      {connectors.map((connector) => (
        <li key={connector.id} className={styles.item}>
          <span className={styles.type}>
            <ConnectorIcon type={connector.type} />
            <bdi>{connector.type}</bdi>{' '}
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
