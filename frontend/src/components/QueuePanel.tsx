import { useState } from 'react'
import { api, CONNECTOR_TYPES, type ConnectorType, type Property } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { nextDays, toDateKey } from '../utils/date'
import { propertyPorts } from '../utils/stations'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { DataState, ErrorText } from './DataState'
import { QueueList } from './QueueList'

// Черга на об'єкт. Показуємо лише ті проміжки, де всі порти вже зайняті:
// на решту можна просто забронювати місце
export function QueuePanel({ property }: { property: Property }) {
  const { t } = useSettings()
  const { user } = useAuth()
  const format = useFormat()
  const [date, setDate] = useState(() => toDateKey(new Date()))
  const [type, setType] = useState<ConnectorType | ''>(user?.connectorType ?? '')
  const [start, setStart] = useState<string | null>(null)
  const { busy, error, run } = useAction()
  const slots = useApi(() => api.getPropertySlots(property.id, date, type), [property.id, date, type], 30_000)
  const queue = useApi(() => api.getMyQueue(), [], 5_000)

  const types = CONNECTOR_TYPES.filter((item) =>
    propertyPorts(property).connectors.some((connector) => connector.type === item),
  )
  const mine = (queue.data ?? []).filter((entry) => entry.property.id === property.id)
  const full = (slots.data ?? []).filter((slot) => slot.freePorts === 0)

  return (
    <div className="grid grid-cols-1 gap-6">
      {mine.length > 0 && <QueueList entries={mine} onChange={queue.reload} />}

      <div className="flex flex-wrap gap-2.5" role="group" aria-label={t.slots.day}>
        {nextDays(7).map((day) => (
          <button
            key={toDateKey(day)}
            type="button"
            className="choice grid text-center"
            aria-pressed={toDateKey(day) === date}
            onClick={() => {
              setDate(toDateKey(day))
              setStart(null)
            }}
          >
            <span>{format.weekday(day)}</span>
            <span>{format.day(day)}</span>
          </button>
        ))}
      </div>

      <label className="field">
        {t.map.connector}
        <select
          value={type}
          onChange={(event) => {
            setType(event.target.value as ConnectorType | '')
            setStart(null)
          }}
        >
          <option value="">{t.common.any}</option>
          {CONNECTOR_TYPES.filter((item) => types.includes(item) || item === type).map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>

      <DataState loading={!slots.data} error={slots.data ? null : slots.error} onRetry={slots.reload} />
      {slots.data && full.length === 0 && (
        <p>{slots.data.length ? t.queue.notNeeded : t.slots.none}</p>
      )}
      {full.length > 0 && (
        <>
          <p>{t.queue.choose}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">
            {full.map((slot) => (
              <button
                key={slot.start}
                type="button"
                className="choice"
                aria-pressed={slot.start === start}
                onClick={() => setStart(slot.start)}
              >
                {format.time(slot.start)}
              </button>
            ))}
          </div>
          <div>
            <button
              type="button"
              className="button"
              disabled={!start || busy}
              onClick={() =>
                run(async () => {
                  await api.joinQueue(property.id, start!, type || null)
                  setStart(null)
                  await queue.reload()
                })
              }
            >
              {t.queue.join}
            </button>
          </div>
        </>
      )}
      <ErrorText code={error} />
    </div>
  )
}
