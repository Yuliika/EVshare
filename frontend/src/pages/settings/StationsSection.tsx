import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, type DayHours, type OwnerStation, type StationSettings } from '../../api'
import { DataState } from '../../components/DataState'
import { NumberField } from '../../components/NumberField'
import { OptionCard } from '../../components/OptionCard'
import { SaveStatus } from '../../components/SaveStatus'
import { Switch } from '../../components/Switch'
import { useSettings } from '../../settings/SettingsContext'
import { weekdayName, WEEK } from '../../utils/date'
import { useAction, useApi } from '../../utils/useApi'

const TIME = 'min-h-11 w-full rounded-control border border-control bg-page px-2.5 py-1.5'

// Власник: тарифи, графік, правила доступу кожного паркомісця.
// Місце записано в адресі, тому сюди можна перейти просто з кабінету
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
      <div className="panel">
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
  const [grace, setGrace] = useState(String(form.graceMinutes))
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
        graceMinutes: Number(grace),
        powerLimitKw: limit ? Number(limit) : null,
      })
      setSaved(true)
      await onSaved()
    })
  }

  return (
    <form onSubmit={submit} onChange={() => setSaved(false)}>
      <div className="panel mt-5">
        <h3>{t.property.spot}</h3>
        <label className="field">
          {t.stationForm.spotNumber}
          <input
            required
            maxLength={10}
            value={form.spotNumber}
            onChange={(event) => change({ spotNumber: event.target.value })}
          />
        </label>
        <Switch
          label={t.property.chargingOnly}
          checked={form.chargingOnly}
          onChange={(chargingOnly) => change({ chargingOnly })}
        />
        <Link to={`/owner/properties/${station.property.id}`}>{t.owner.toProperty}</Link>
      </div>

      <div className="panel">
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
        <NumberField label={t.stationSettings.grace} value={grace} onChange={setGrace} max="240" step="1" />
        <p className="text-muted">{t.stationSettings.tariffNote}</p>
      </div>

      <HoursFields value={form.hours} onChange={(hours) => change({ hours })} />

      <div className="panel">
        <h3>{t.stationSettings.access}</h3>
        <p className="text-muted">{t.stationSettings.accessHint}</p>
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

      <div className="panel">
        <h3 id="mode-title">{t.stationSettings.mode}</h3>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3" role="radiogroup" aria-labelledby="mode-title">
          {(['instant', 'manual'] as const).map((mode) => (
            <OptionCard
              key={mode}
              name="mode"
              checked={form.bookingMode === mode}
              onChange={() => change({ bookingMode: mode })}
              text={t.stationSettings[mode]}
            />
          ))}
        </div>
        {form.bookingMode === 'manual' && <p className="text-muted">{t.stationSettings.manualHint}</p>}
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

      <div className="panel">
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
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <button className="button" disabled={busy}>
            {t.common.save}
          </button>
          <SaveStatus saved={saved} error={error} />
        </div>
      </div>
    </form>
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
    <div className="panel">
      <h3>{t.stationPage.schedule}</h3>
      <div>
        {WEEK.map((day) => {
          const item = value.find((one) => one.day === day)
          const name = weekdayName(day, language, 'long')
          return (
            <div key={day} className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-1.5 xs:grid-cols-[minmax(8.5rem,1fr)_repeat(2,minmax(6.5rem,8rem))]">
              <label className="check max-xs:col-span-2">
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
                    className={TIME}
                    required
                    step="1800"
                    aria-label={`${name}: ${t.stationForm.open}`}
                    value={item.open}
                    onChange={(event) => setDay(day, { open: event.target.value })}
                  />
                  {/* Поле часу не вміє показувати 24:00, тому північ — це 00:00 */}
                  <input
                    type="time"
                    className={TIME}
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
                <span className="col-span-2 text-muted">{t.station.status.closed}</span>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-muted">{t.stationSettings.midnight}</p>
      {first && (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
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
