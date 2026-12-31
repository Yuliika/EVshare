import { Link } from 'react-router'
import { api, type QueueEntry } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { ErrorText } from './DataState'
import { StatusBadge } from './StatusBadge'

interface Props {
  entries: QueueEntry[]
  onChange: () => Promise<void>
}

// Черги водія. Коли порт звільнився, замість номера в черзі з'являється кнопка «Забронювати»
export function QueueList({ entries, onChange }: Props) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { busy, error, run } = useAction()

  return (
    <>
      <ErrorText code={error} />
      <ul className="grid gap-3">
        {entries.map((entry) => (
          <li key={entry.id} className="card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <p>
                <strong>
                  {format.dateTime(entry.start)}–{format.time(entry.end)}
                </strong>
              </p>
              <p>
                <Link to={`/properties/${entry.property.id}`}>{local(entry.property.name)}</Link>
                {entry.connectorType && `, ${entry.connectorType}`}
              </p>
              {entry.offer ? (
                <>
                  <StatusBadge tone="ok">
                    {t.queue.offered}: {t.property.spot} {entry.offer.station.spotNumber}
                  </StatusBadge>
                  <p>
                    {t.queue.until} {format.time(entry.offer.expiresAt)}
                  </p>
                </>
              ) : (
                <StatusBadge tone="warn">
                  {t.queue.position}: {entry.position}
                </StatusBadge>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              {entry.offer && (
                <Link
                  className="button"
                  to={`/stations/${entry.offer.station.id}/booking?${new URLSearchParams({
                    connector: String(entry.offer.connector.id),
                    start: entry.start,
                  })}`}
                >
                  {t.stationPage.book}
                </Link>
              )}
              <button
                type="button"
                className="button button--outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api.leaveQueue(entry.id)
                    await onChange()
                  })
                }
              >
                {t.queue.leave}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
