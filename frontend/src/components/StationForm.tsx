import { useState, type FormEvent } from 'react'
import { api, CONNECTOR_TYPES, type City, type ConnectorType } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { CITIES, CITY_CODES } from '../utils/cities'
import { useAction } from '../utils/useApi'
import { ErrorText } from './DataState'
import { LocationPicker } from './LocationPicker'
import { TariffFields, type Tariff } from './TariffFields'

// Центр міста як текст для полів форми
const cityPlace = (city: City) => ({ lat: String(CITIES[city][0]), lng: String(CITIES[city][1]) })

// Форма «Додати станцію» в кабінеті власника
export function StationForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const { t } = useSettings()
  const { user } = useAuth()
  const [city, setCity] = useState<City>(user?.city ?? 'lviv')
  const { busy, error, run } = useAction()
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [place, setPlace] = useState(() => cityPlace(city))
  const [tariff, setTariff] = useState<Tariff>({
    price: '15',
    schedule: { days: [0, 1, 2, 3, 4, 5, 6], open: '08:00', close: '22:00' },
  })
  // key потрібен React, щоб не переплутати рядки, коли один прибрали
  const [connectors, setConnectors] = useState([{ key: 0, type: 'CCS2' as ConnectorType, power: '60' }])

  const changeConnector = (key: number, part: Partial<(typeof connectors)[number]>) =>
    setConnectors(connectors.map((item) => (item.key === key ? { ...item, ...part } : item)))

  function submit(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      await api.createStation({
        name,
        address,
        city,
        lat: Number(place.lat),
        lng: Number(place.lng),
        pricePerKwh: Number(tariff.price),
        schedule: tariff.schedule,
        connectors: connectors.map((item) => ({ type: item.type, powerKw: Number(item.power) })),
      })
      onCreated()
    })
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h3>{t.owner.addStation}</h3>
      <label className="field">
        {t.stationForm.name}
        <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        {t.stationForm.address}
        <input required maxLength={120} value={address} onChange={(e) => setAddress(e.target.value)} />
      </label>

      <label className="field">
        {t.stationForm.city}
        <select
          value={city}
          onChange={(e) => {
            const next = e.target.value as City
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

      <fieldset className="fieldset">
        <legend>{t.stationForm.place}</legend>
        <p className="muted">{t.stationForm.placeHint}</p>
        <LocationPicker
          key={city}
          lat={Number(place.lat)}
          lng={Number(place.lng)}
          label={t.stationForm.place}
          onChange={(lat, lng) => setPlace({ lat: String(lat), lng: String(lng) })}
        />
        <div className="row">
          <label className="field">
            {t.stationForm.lat}
            <input
              type="number"
              required
              min="-90"
              max="90"
              step="any"
              value={place.lat}
              onChange={(e) => setPlace({ ...place, lat: e.target.value })}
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
              onChange={(e) => setPlace({ ...place, lng: e.target.value })}
            />
          </label>
        </div>
      </fieldset>

      <TariffFields value={tariff} onChange={setTariff} />

      <fieldset className="fieldset">
        <legend>{t.stationForm.connectors}</legend>
        {connectors.map((item) => (
          <div key={item.key} className="row">
            <label className="field">
              {t.stationForm.type}
              <select
                value={item.type}
                onChange={(e) => changeConnector(item.key, { type: e.target.value as ConnectorType })}
              >
                {CONNECTOR_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label className="field">
              {t.stationForm.power}
              <input
                type="number"
                required
                min="1"
                max="400"
                step="any"
                value={item.power}
                onChange={(e) => changeConnector(item.key, { power: e.target.value })}
              />
            </label>
            {connectors.length > 1 && (
              <button
                type="button"
                className="button button--outline"
                onClick={() => setConnectors(connectors.filter((other) => other !== item))}
              >
                {t.stationForm.removeConnector}
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="button button--outline"
          onClick={() =>
            setConnectors([
              ...connectors,
              { key: Math.max(...connectors.map((c) => c.key)) + 1, type: 'Type 2', power: '22' },
            ])
          }
        >
          {t.stationForm.addConnector}
        </button>
      </fieldset>

      <ErrorText code={error} />
      <div className="row">
        <button className="button" disabled={busy}>
          {t.stationForm.submit}
        </button>
        <button type="button" className="button button--outline" onClick={onCancel}>
          {t.common.cancel}
        </button>
      </div>
    </form>
  )
}
