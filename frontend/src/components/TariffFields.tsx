import type { Schedule } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { weekdayName, WEEK } from '../utils/date'

export interface Tariff {
  price: string // текст із поля; на число перетворюємо під час збереження
  schedule: Schedule
}

interface Props {
  value: Tariff
  onChange: (value: Tariff) => void
}

// Поля ціни й графіка. Спільні для нової станції та редагування наявної
export function TariffFields({ value, onChange }: Props) {
  const { t, language } = useSettings()
  const { price, schedule } = value
  const allDay = schedule.open === '00:00' && schedule.close === '24:00'
  const setSchedule = (part: Partial<Schedule>) =>
    onChange({ price, schedule: { ...schedule, ...part } })

  return (
    <>
      <label className="field">
        {t.stationForm.price}
        <input
          type="number"
          required
          min="0.1"
          max="100"
          step="0.1"
          value={price}
          onChange={(event) => onChange({ price: event.target.value, schedule })}
        />
      </label>

      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-2 font-label">{t.stationForm.days}</legend>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          {WEEK.map((day) => (
            <label key={day} className="check">
              <input
                type="checkbox"
                checked={schedule.days.includes(day)}
                onChange={(event) =>
                  setSchedule({
                    days: event.target.checked
                      ? [...schedule.days, day]
                      : schedule.days.filter((item) => item !== day),
                  })
                }
              />
              {weekdayName(day, language)}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="check">
        <input
          type="checkbox"
          checked={allDay}
          onChange={(event) =>
            setSchedule(
              event.target.checked
                ? { open: '00:00', close: '24:00' }
                : { open: '08:00', close: '22:00' },
            )
          }
        />
        {t.stationForm.allDay}
      </label>

      {!allDay && (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <label className="field">
            {t.stationForm.open}
            <input
              type="time"
              required
              step="1800"
              value={schedule.open}
              onChange={(event) => setSchedule({ open: event.target.value })}
            />
          </label>
          <label className="field">
            {t.stationForm.close}
            {/* Поле часу не вміє показувати 24:00, тому північ — це 00:00 */}
            <input
              type="time"
              required
              step="1800"
              value={schedule.close === '24:00' ? '00:00' : schedule.close}
              onChange={(event) =>
                setSchedule({ close: event.target.value === '00:00' ? '24:00' : event.target.value })
              }
            />
          </label>
        </div>
      )}
    </>
  )
}
