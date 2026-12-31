import { useState } from 'react'
import { AMENITIES, CONNECTOR_TYPES, type Amenity, type ConnectorType, type Station, type User } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import { Icon } from './Icon'
import styles from './MapFilters.module.css'

const POWERS = [22, 50, 100]

export const NO_FILTERS = {
  type: '' as ConnectorType | '',
  power: 0,
  maxPrice: null as number | null, // null — будь-яка ціна
  freeOnly: false,
  amenities: [] as Amenity[],
}
export type Filters = typeof NO_FILTERS

// Водієві одразу підставляємо фільтри з його налаштувань
export function defaultFilters(user: User | null): Filters {
  if (user?.role !== 'driver') return NO_FILTERS
  return {
    ...NO_FILTERS,
    type: user.connectorType ?? '',
    amenities: AMENITIES.filter((item) => user.defaultFilters[item]),
  }
}

// Чи підходить станція під фільтри
export function matches(station: Station, filters: Filters) {
  return (
    station.pricePerKwh <= (filters.maxPrice ?? Infinity) &&
    filters.amenities.every((item) => station.amenities[item]) &&
    // Усі умови має виконувати один і той самий конектор
    station.connectors.some(
      (connector) =>
        (!filters.type || connector.type === filters.type) &&
        connector.powerKw >= filters.power &&
        (!filters.freeOnly || connector.status === 'free'),
    )
  )
}

interface Props {
  value: Filters
  onChange: (filters: Filters) => void
  stations: Station[] // з них беремо найменшу й найбільшу ціну
}

// Кнопка «Фільтри» й поля, які вона відкриває
export function MapFilters({ value, onChange, stations }: Props) {
  const { t } = useSettings()
  const format = useFormat()
  const [open, setOpen] = useState(false)
  const change = (part: Partial<Filters>) => onChange({ ...value, ...part })

  const prices = stations.map((station) => station.pricePerKwh)
  const lowest = Math.floor(Math.min(...prices, 100))
  const highest = Math.ceil(Math.max(...prices, 0))

  // Скільки фільтрів зараз діє
  const count =
    [value.type, value.power, value.maxPrice !== null, value.freeOnly].filter(Boolean).length +
    value.amenities.length

  return (
    <div className={styles.box}>
      <div className={styles.buttons}>
        <button
          type="button"
          className="button button--outline"
          aria-expanded={open}
          aria-controls="map-filters"
          onClick={() => setOpen(!open)}
        >
          <Icon name="filter" size={20} />
          {t.map.filters}
          {count > 0 && <span className={styles.count}>{count}</span>}
        </button>
        {count > 0 && (
          <button type="button" className={styles.reset} onClick={() => onChange(NO_FILTERS)}>
            {t.map.reset}
          </button>
        )}
      </div>

      {open && (
        <div id="map-filters" className={`card ${styles.fields}`}>
          <label className="field">
            {t.map.connector}
            <select
              value={value.type}
              onChange={(event) => change({ type: event.target.value as ConnectorType | '' })}
            >
              <option value="">{t.common.any}</option>
              {CONNECTOR_TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </label>

          <label className="field">
            {t.map.power}
            <select
              value={value.power}
              onChange={(event) => change({ power: Number(event.target.value) })}
            >
              <option value={0}>{t.map.powerAny}</option>
              {POWERS.map((power) => (
                <option key={power} value={power}>
                  {t.map.powerFrom} {power} {t.station.kw}
                </option>
              ))}
            </select>
          </label>

          <label className={`field ${styles.wide}`}>
            {t.map.maxPrice} {format.price(value.maxPrice ?? highest)} {t.station.perKwh}
            <input
              type="range"
              min={lowest}
              max={highest}
              step={0.5}
              value={value.maxPrice ?? highest}
              onChange={(event) => {
                const price = Number(event.target.value)
                change({ maxPrice: price >= highest ? null : price })
              }}
            />
          </label>

          <div className={styles.wide}>
            <label className="check">
              <input
                type="checkbox"
                checked={value.freeOnly}
                onChange={(event) => change({ freeOnly: event.target.checked })}
              />
              {t.map.freeOnly}
            </label>
            {AMENITIES.map((item) => (
              <label key={item} className="check">
                <input
                  type="checkbox"
                  checked={value.amenities.includes(item)}
                  onChange={(event) =>
                    change({
                      amenities: event.target.checked
                        ? [...value.amenities, item]
                        : value.amenities.filter((other) => other !== item),
                    })
                  }
                />
                {t.amenities[item]}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
