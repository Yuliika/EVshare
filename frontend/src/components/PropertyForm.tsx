import { useState, type FormEvent } from 'react'
import { api, type City, type OwnerProperty, type PropertyRules } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { CITIES, CITY_CODES } from '../utils/cities'
import { useAction } from '../utils/useApi'
import { LocationPicker } from './LocationPicker'
import { SaveStatus } from './SaveStatus'

// Центр міста як текст для полів форми
const cityPlace = (city: City) => ({ lat: String(CITIES[city][0]), lng: String(CITIES[city][1]) })

interface Props {
  property?: OwnerProperty // немає — додаємо новий об'єкт
  onSaved: (property: OwnerProperty) => void
  onCancel?: () => void
}

// Назва, тип, адреса й правила доступу об'єкта. Місто й точку на мапі вказуємо лише для нового
export function PropertyForm({ property, onSaved, onCancel }: Props) {
  const { t } = useSettings()
  const { user } = useAuth()
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  const [rules, setRules] = useState<PropertyRules>({
    name: property?.name.uk ?? '',
    type: property?.type ?? 'residential',
    address: property?.address.uk ?? '',
    description: property?.description.uk ?? '',
    accessMode: property?.accessMode ?? 'public',
    accessInstructions: property?.accessInstructions ?? '',
    gateCode: property?.gateCode ?? '',
  })
  const [city, setCity] = useState<City>(user?.city ?? 'lviv')
  const [place, setPlace] = useState(() => cityPlace(city))
  const change = (part: Partial<PropertyRules>) => setRules({ ...rules, ...part })

  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    run(async () => {
      const result = property
        ? await api.updateProperty(property.id, rules)
        : await api.createProperty({ ...rules, city, lat: Number(place.lat), lng: Number(place.lng) })
      setSaved(true)
      onSaved(result)
    })
  }

  return (
    <form className="card grid max-w-2xl gap-5 p-panel" onSubmit={submit} onChange={() => setSaved(false)}>
      {!property && <h3>{t.owner.addProperty}</h3>}
      <label className="field">
        {t.stationForm.name}
        <input
          required
          maxLength={60}
          value={rules.name}
          onChange={(event) => change({ name: event.target.value })}
        />
      </label>
      <label className="field">
        {t.stationForm.type}
        <select
          value={rules.type}
          onChange={(event) => change({ type: event.target.value as PropertyRules['type'] })}
        >
          <option value="residential">{t.property.residential}</option>
          <option value="business">{t.property.business}</option>
        </select>
      </label>
      <label className="field">
        {t.stationForm.address}
        <input
          required
          maxLength={120}
          value={rules.address}
          onChange={(event) => change({ address: event.target.value })}
        />
      </label>
      <label className="field">
        {t.owner.description}
        <textarea
          rows={3}
          maxLength={500}
          value={rules.description}
          onChange={(event) => change({ description: event.target.value })}
        />
      </label>

      {!property && (
        <>
          <label className="field">
            {t.stationForm.city}
            <select
              value={city}
              onChange={(event) => {
                const next = event.target.value as City
                setCity(next)
                setPlace(cityPlace(next)) // мапа нижче переходить у вибране місто
              }}
            >
              {CITY_CODES.map((code) => (
                <option key={code} value={code}>
                  {t.settings.cities[code]}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="grid min-w-0 gap-3">
            <legend className="mb-2 font-label">{t.stationForm.place}</legend>
            <p className="text-muted">{t.stationForm.placeHint}</p>
            <LocationPicker
              key={city}
              lat={Number(place.lat)}
              lng={Number(place.lng)}
              label={t.stationForm.place}
              onChange={(lat, lng) => setPlace({ lat: String(lat), lng: String(lng) })}
            />
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              <label className="field">
                {t.stationForm.lat}
                <input
                  type="number"
                  required
                  min="-90"
                  max="90"
                  step="any"
                  value={place.lat}
                  onChange={(event) => setPlace({ ...place, lat: event.target.value })}
                />
              </label>
              <label className="field">
                {t.stationForm.lng}
                <input
                  type="number"
                  required
                  min="-180"
                  max="180"
                  step="any"
                  value={place.lng}
                  onChange={(event) => setPlace({ ...place, lng: event.target.value })}
                />
              </label>
            </div>
          </fieldset>
        </>
      )}

      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-2 font-label">{t.owner.whoCanBook}</legend>
        {(['public', 'members'] as const).map((mode) => (
          <label key={mode} className="check">
            <input
              type="radio"
              name="access"
              checked={rules.accessMode === mode}
              onChange={() => change({ accessMode: mode })}
            />
            {t.property[mode]}
          </label>
        ))}
      </fieldset>
      <label className="field">
        {t.stationSettings.instructions}
        <textarea
          rows={3}
          maxLength={500}
          value={rules.accessInstructions}
          onChange={(event) => change({ accessInstructions: event.target.value })}
        />
      </label>
      <label className="field">
        {t.access.gateCode}
        <input
          maxLength={20}
          autoComplete="off"
          value={rules.gateCode}
          onChange={(event) => change({ gateCode: event.target.value })}
        />
        <small>{t.owner.gateHint}</small>
      </label>

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <button className="button" disabled={busy}>
          {property ? t.common.save : t.owner.addProperty}
        </button>
        {onCancel && (
          <button type="button" className="button button--outline" onClick={onCancel}>
            {t.common.cancel}
          </button>
        )}
        <SaveStatus saved={saved} error={error} />
      </div>
    </form>
  )
}
