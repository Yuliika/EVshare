import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, type DayHours, type OwnerStation, type StationSettings } from '../../api'
import { DataState } from '../../components/DataState'
import { SaveStatus } from '../../components/SaveStatus'
import { Switch } from '../../components/Switch'
import { useSettings } from '../../settings/SettingsContext'
import { weekdayName, WEEK } from '../../utils/date'
import { useAction, useApi } from '../../utils/useApi'
import styles from './SettingsPage.module.css'

// Власник: тарифи, графік, правила доступу кожної станції.
// Станцію записано в адресі, тому сюди можна перейти просто з кабінету
export function StationsSection() {
  const { t, local } = useSettings()
  const [query, setQuery] = useSearchParams()
  const { data, error, reload } = useApi(() => api.getMyStations(), [])

  if (!data) return <DataState loading error={error} onRetry={reload} />
  if (data.length === 0) {
    return (
      <p>
        {t.owner.noStations} <Link to="/owner">{t.owner.addStation}</Link>
      </p>
    )
  }

  const station = data.find((item) => String(item.id) === query.get('station')) ?? data[0]
  return (
    <>
      <div className={`card ${styles.block}`}>
        <label className="field">
          {t.common.station}
          <select
            value={station.id}
            onChange={(event) =>
              setQuery({ section: 'stations', station: event.target.value }, { replace: true })
            }
          >
            {data.map((item) => (
              <option key={item.id} value={item.id}>
                {local(item.name)}, {local(item.address)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <StationForm key={station.id} station={station} onSaved={reload} />
    </>
  )
}

// Числа у формі — текст, доки їх не збережено: інакше поле не можна було б очистити
function StationForm({
  station,
  onSaved,
}: {
  station: OwnerStation
  onSaved: () => Promise<void>
}) {
  const { t } = useSettings()
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  const [form, setForm] = useState(station.settings)
  const [price, setPrice] = useState(String(form.pricePerKwh))
  const [sessionFee, setSessionFee] = useState(String(form.sessionFee))
  const [idleFee, setIdleFee] = useState(String(form.idleFee))
  const [limit, setLimit] = useState(String(form.powerLimitKw ?? ''))

  const change = (part: Partial<StationSettings>) => {
    setForm({ ...form, ...part })
    setSaved(false)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    run(async () => {
      await api.updateStationSettings(station.id, {
        ...form,
        pricePerKwh: Number(price),
        sessionFee: Number(sessionFee),
        idleFee: Number(idleFee),
        powerLimitKw: limit ? Number(limit) : null,
      })
      setSaved(true)
      await onSaved()
    })
  }

  return (
    <form onSubmit={submit} onChange={() => setSaved(false)}>
      <div className={`card ${styles.block}`} style={{ marginTop: '1.25rem' }}>
        <h3>{t.stationSettings.tariff}</h3>
        <NumberField label={t.stationForm.price} value={price} onChange={setPrice} min="0.01" max="100" />
        <NumberField
          label={t.stationSettings.sessionFee}
          value={sessionFee}
          onChange={setSessionFee}
          max="1000"
        />
        <NumberField
          label={t.stationSettings.idleFee}
          hint={t.stationSettings.idleHint}
          value={idleFee}
          onChange={setIdleFee}
          max="100"
        />
        <p className="muted">{t.stationSettings.tariffNote}</p>
      </div>

      <HoursFields value={form.hours} onChange={(hours) => change({ hours })} />

      <div className={`card ${styles.block}`}>
        <h3>{t.stationSettings.access}</h3>
        <p className="muted">{t.stationSettings.accessHint}</p>
        <label className="field">
          {t.stationSettings.instructions}
          <textarea
            rows={3}
            maxLength={500}
            value={form.accessInstructions}
            onChange={(event) => change({ accessInstructions: event.target.value })}
          />
        </label>
        <label className="field">
          {t.access.gateCode}
          <input
            maxLength={20}
            autoComplete="off"
            value={form.gateCode}
            onChange={(event) => change({ gateCode: event.target.value })}
          />
        </label>
      </div>

      <div className={`card ${styles.block}`}>
        <h3 id="mode-title">{t.stationSettings.mode}</h3>
        <div className={styles.options} role="radiogroup" aria-labelledby="mode-title">
          {(['instant', 'manual'] as const).map((mode) => (
            <label key={mode} className={styles.option}>
              <span className={styles.label}>
                <input
                  type="radio"
                  name="mode"
                  checked={form.bookingMode === mode}
                  onChange={() => change({ bookingMode: mode })}
                />
                {t.stationSettings[mode]}
              </span>
            </label>
          ))}
        </div>
        {form.bookingMode === 'manual' && <p className="muted">{t.stationSettings.manualHint}</p>}
        <NumberField
          label={t.stationSettings.limit}
          hint={t.stationSettings.limitHint}
          value={limit}
          onChange={setLimit}
          required={false}
          min="1"
          max="400"
          step="0.1"
        />
      </div>

      <div className={`card ${styles.block}`}>
        <h3>{t.amenities.title}</h3>
        <div>
          <Switch
            label={t.amenities.parking}
            checked={form.hasParking}
            onChange={(hasParking) => change({ hasParking })}
          />
          <Switch
            label={t.amenities.gated}
            checked={form.isGated}
            onChange={(isGated) => change({ isGated })}
          />
          <Switch
            label={t.amenities.guarded}
            checked={form.isGuarded}
            onChange={(isGuarded) => change({ isGuarded })}
          />
        </div>
        <div className="row">
          <button className="button" disabled={busy}>
            {t.common.save}
          </button>
          <SaveStatus saved={saved} error={error} />
        </div>
      </div>
    </form>
  )
}

interface NumberProps {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  min?: string
  max: string
  step?: string
}

function NumberField({
  label,
  hint,
  onChange,
  required = true,
  min = '0',
  step = '0.01',
  ...rest
}: NumberProps) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        required={required}
        min={min}
        step={step}
        {...rest}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && <small>{hint}</small>}
    </label>
  )
}

// Графік: для кожного дня тижня свої години
function HoursFields({
  value,
  onChange,
}: {
  value: DayHours[]
  onChange: (value: DayHours[]) => void
}) {
  const { t, language } = useSettings()
  const first = WEEK.map((day) => value.find((item) => item.day === day)).find(Boolean)

  const setDay = (day: number, part: Partial<DayHours>) =>
    onChange(value.map((item) => (item.day === day ? { ...item, ...part } : item)))

  return (
    <div className={`card ${styles.block}`}>
      <h3>{t.stationPage.schedule}</h3>
      <div>
        {WEEK.map((day) => {
          const item = value.find((one) => one.day === day)
          const name = weekdayName(day, language, 'long')
          return (
            <div key={day} className={styles.day}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!item}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...value, { open: '08:00', close: '22:00', ...first, day }]
                        : value.filter((one) => one.day !== day),
                    )
                  }
                />
                {name}
              </label>
              {item ? (
                <>
                  <input
                    type="time"
                    required
                    step="1800"
                    aria-label={`${name}: ${t.stationForm.open}`}
                    value={item.open}
                    onChange={(event) => setDay(day, { open: event.target.value })}
                  />
                  {/* Поле часу не вміє показувати 24:00, тому північ — це 00:00 */}
                  <input
                    type="time"
                    required
                    step="1800"
                    aria-label={`${name}: ${t.stationForm.close}`}
                    value={item.close === '24:00' ? '00:00' : item.close}
                    onChange={(event) =>
                      setDay(day, {
                        close: event.target.value === '00:00' ? '24:00' : event.target.value,
                      })
                    }
                  />
                </>
              ) : (
                <span className={styles.closed}>{t.station.status.closed}</span>
              )}
            </div>
          )
        })}
      </div>
      <p className="muted">{t.stationSettings.midnight}</p>
      {first && (
        <div className="row">
          <button
            type="button"
            className="button button--outline"
            onClick={() => onChange(value.map((item) => ({ ...first, day: item.day })))}
          >
            {t.stationSettings.copy}
          </button>
          <button
            type="button"
            className="button button--outline"
            onClick={() => onChange(WEEK.map((day) => ({ day, open: '00:00', close: '24:00' })))}
          >
            {t.stationPage.allDay}
          </button>
        </div>
      )}
    </div>
  )
}
