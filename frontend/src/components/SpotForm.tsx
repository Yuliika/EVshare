import { useState, type FormEvent } from 'react'
import { api, CONNECTOR_TYPES, type ConnectorType, type OwnerProperty } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'
import { ErrorText } from './DataState'
import { NumberField } from './NumberField'
import { TariffFields, type Tariff } from './TariffFields'

interface Props {
  property: OwnerProperty
  onCreated: () => void
  onCancel: () => void
}

// Форма «Додати місце»: одне паркомісце з одним портом
export function SpotForm({ property, onCreated, onCancel }: Props) {
  const { t } = useSettings()
  const { busy, error, run } = useAction()
  // Ціни підставляємо такі самі, як у сусіднього місця
  const neighbour = property.stations[0]
  const [number, setNumber] = useState('')
  const [chargingOnly, setChargingOnly] = useState(true)
  const [type, setType] = useState<ConnectorType>('Type 2')
  const [power, setPower] = useState('22')
  const [tariff, setTariff] = useState<Tariff>({
    price: String(neighbour?.pricePerKwh ?? 12),
    schedule: { days: [0, 1, 2, 3, 4, 5, 6], open: '00:00', close: '24:00' },
  })
  const [idleFee, setIdleFee] = useState(String(neighbour?.idleFee ?? 2))
  const [grace, setGrace] = useState(String(neighbour?.graceMinutes ?? 10))

  function submit(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      await api.createSpot({
        propertyId: property.id,
        spotNumber: number.trim() || undefined,
        chargingOnly,
        pricePerKwh: Number(tariff.price),
        sessionFee: neighbour?.sessionFee ?? 0,
        idleFee: Number(idleFee),
        graceMinutes: Number(grace),
        schedule: tariff.schedule,
        connectors: [{ type, powerKw: Number(power) }],
      })
      onCreated()
    })
  }

  return (
    <form className="card grid max-w-2xl gap-5 p-panel" onSubmit={submit}>
      <h3>{t.owner.addStation}</h3>
      <label className="field">
        {t.stationForm.spotNumber}
        <input maxLength={10} value={number} onChange={(event) => setNumber(event.target.value)} />
        <small>{t.stationForm.spotHint}</small>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={chargingOnly}
          onChange={(event) => setChargingOnly(event.target.checked)}
        />
        {t.property.chargingOnly}
      </label>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <label className="field">
          {t.common.connector}
          <select value={type} onChange={(event) => setType(event.target.value as ConnectorType)}>
            {CONNECTOR_TYPES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <NumberField label={t.stationForm.power} value={power} onChange={setPower} min="1" max="400" step="any" />
      </div>
      <TariffFields value={tariff} onChange={setTariff} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <NumberField label={t.stationSettings.idleFee} value={idleFee} onChange={setIdleFee} max="100" />
        <NumberField label={t.stationSettings.grace} value={grace} onChange={setGrace} max="240" step="1" />
      </div>
      <ErrorText code={error} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <button className="button" disabled={busy}>
          {t.owner.addStation}
        </button>
        <button type="button" className="button button--outline" onClick={onCancel}>
          {t.common.cancel}
        </button>
      </div>
    </form>
  )
}
