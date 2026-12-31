import { Link } from 'react-router'
import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { ConnectorIcon } from './ConnectorIcon'
import { ConnectorStatus } from './ConnectorStatus'

// Паркомісця об'єкта списком: номер, порт і стан. Кожне місце — посилання на свою сторінку
export function SpotList({ stations }: { stations: Station[] }) {
  const { t } = useSettings()

  return (
    <ul aria-label={t.property.spots}>
      {stations.flatMap((station) =>
        station.connectors.map((connector) => (
          <li key={`${station.id}-${connector.id}`} className="flex justify-between gap-4 border-t border-line py-2.25">
            <span className="inline-flex items-center gap-1.5">
              <Link className="link" to={`/stations/${station.id}`}>
                {t.property.spot} {station.spotNumber}
              </Link>
              <ConnectorIcon type={connector.type} />
              <span className="text-muted">
                <bdi>{connector.type}</bdi>, {connector.powerKw} {t.station.kw}
              </span>
            </span>
            <ConnectorStatus status={connector.status} />
          </li>
        )),
      )}
    </ul>
  )
}
