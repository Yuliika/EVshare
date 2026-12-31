import type { Connector } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { ConnectorIcon } from './ConnectorIcon'
import { ConnectorStatus } from './ConnectorStatus'

// Перелік конекторів станції: тип, потужність і стан.
// Стан завжди підписаний словом, щоб не покладатися лише на колір
export function ConnectorList({ connectors }: { connectors: Connector[] }) {
  const { t } = useSettings()

  return (
    <ul>
      {connectors.map((connector) => (
        <li key={connector.id} className="flex justify-between gap-4 border-t border-line py-2.25">
          <span className="inline-flex items-center gap-1.5">
            <ConnectorIcon type={connector.type} />
            <bdi>{connector.type}</bdi>{' '}
            <span className="text-muted">
              {connector.powerKw} {t.station.kw}
            </span>
          </span>
          <ConnectorStatus status={connector.status} />
        </li>
      ))}
    </ul>
  )
}
