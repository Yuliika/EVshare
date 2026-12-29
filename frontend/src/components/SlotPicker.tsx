import { useState } from 'react'
import { api, type Slot, type Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { nextDays, toDateKey } from '../utils/date'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { DataState } from './DataState'
import styles from './SlotPicker.module.css'

export interface SlotChoice {
  connectorId: number
  start: string | null
}

interface Props {
  station: Station
  value: SlotChoice
  onChange: (value: SlotChoice) => void
}

// Календар: конектор → день → вільний слот.
// Використовується на сторінці станції й на сторінці бронювання
export function SlotPicker({ station, value, onChange }: Props) {
  const { t } = useSettings()
  const format = useFormat()
  const [date, setDate] = useState(() => toDateKey(value.start ? new Date(value.start) : new Date()))
  const connector = station.connectors.find((c) => c.id === value.connectorId)
  const { data: slots, error, reload } = useApi(
    () => api.getSlots(station.id, value.connectorId, date),
    [station.id, value.connectorId, date],
    30_000,
  )

  const slotLabel = (slot: Slot) =>
    slot.free ? undefined : `${format.time(slot.start)}, ${t.slots.taken}`

  return (
    <div className={styles.picker}>
      <div className={styles.group} role="group" aria-label={t.common.connector}>
        {station.connectors.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.choice}
            aria-pressed={item.id === value.connectorId}
            onClick={() => onChange({ connectorId: item.id, start: null })}
          >
            {item.type}, {item.powerKw} {t.station.kw}
          </button>
        ))}
      </div>

      <div className={styles.group} role="group" aria-label={t.slots.day}>
        {nextDays(7).map((day) => (
          <button
            key={toDateKey(day)}
            type="button"
            className={`${styles.choice} ${styles.day}`}
            aria-pressed={toDateKey(day) === date}
            onClick={() => {
              setDate(toDateKey(day))
              onChange({ ...value, start: null })
            }}
          >
            <span>{format.weekday(day)}</span>
            <span>{format.day(day)}</span>
          </button>
        ))}
      </div>

      <DataState loading={!slots} error={slots ? null : error} onRetry={reload} />
      {connector?.status === 'fault' ? (
        <p>{t.slots.fault}</p>
      ) : (
        slots && (
          <>
            {slots.length === 0 && <p>{t.slots.none}</p>}
            <div className={styles.slots}>
              {slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  className={`${styles.choice} ${slot.free ? '' : styles.taken}`}
                  disabled={!slot.free}
                  aria-label={slotLabel(slot)}
                  aria-pressed={slot.start === value.start}
                  onClick={() => onChange({ ...value, start: slot.start })}
                >
                  {format.time(slot.start)}
                </button>
              ))}
            </div>
            {slots.length > 0 && <p className={`muted ${styles.note}`}>{t.slots.note}</p>}
          </>
        )
      )}
    </div>
  )
}
