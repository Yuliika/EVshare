import { CONNECTOR_TYPES, type ConnectorType, type User } from '../api'
import { useSettings } from '../settings/SettingsContext'

// Конектор і потужність авто. Поля спільні для профілю й налаштувань
export interface Charging {
  connector: ConnectorType | ''
  maxPower: string // текст із поля; порожньо означає «не вказано»
}

export const chargingOf = (user: User): Charging => ({
  connector: user.connectorType ?? '',
  maxPower: user.maxPowerKw === null ? '' : String(user.maxPowerKw),
})

// Перетворює поля форми на дані для сервера
export const chargingInput = ({ connector, maxPower }: Charging) => ({
  connectorType: connector || null,
  maxPowerKw: maxPower ? Number(maxPower) : null,
})

export function CarFields({
  value,
  onChange,
}: {
  value: Charging
  onChange: (value: Charging) => void
}) {
  const { t } = useSettings()
  return (
    <>
      <label className="field">
        {t.car.connector}
        <select
          value={value.connector}
          onChange={(e) => onChange({ ...value, connector: e.target.value as ConnectorType | '' })}
        >
          <option value="">{t.common.notSet}</option>
          {CONNECTOR_TYPES.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      </label>
      <label className="field">
        {t.car.maxPower}
        <input
          type="number"
          min="1"
          max="400"
          step="0.1"
          value={value.maxPower}
          onChange={(e) => onChange({ ...value, maxPower: e.target.value })}
        />
        <small>{t.car.maxPowerHint}</small>
      </label>
    </>
  )
}
