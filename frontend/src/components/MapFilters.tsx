import { useState } from 'react'
import { AMENITIES, CONNECTOR_TYPES, type Amenity, type ConnectorType, type Property, type Station, type User } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import { Icon } from './Icon'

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

// Лишає об'єкти з відповідними місцями, а в кожному — лише ці місця
export const applyFilters = (properties: Property[], filters: Filters) =>
  properties
    .map((property) => ({
      ...property,
      stations: property.stations.filter((station) => matches(station, filters)),
    }))
    .filter((property) => property.stations.length > 0)

// Чи підходить місце під фільтри
function matches(station: Station, filters: Filters) {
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
  properties: Property[] // з них беремо найменшу й найбільшу ціну
}

// Кнопка «Фільтри» й поля, які вона відкриває
export function MapFilters({ value, onChange, properties }: Props) {
  const { t } = useSettings()
  const format = useFormat()
  const [open, setOpen] = useState(false)
  const change = (part: Partial<Filters>) => onChange({ ...value, ...part })

  const prices = properties.flatMap((property) => property.stations.map((station) => station.pricePerKwh))
  const lowest = Math.floor(Math.min(...prices, 100))
  const highest = Math.ceil(Math.max(...prices, 0))

  // Скільки фільтрів зараз діє
  const count =
    [value.type, value.power, value.maxPrice !== null, value.freeOnly].filter(Boolean).length +
    value.amenities.length

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          className="button button--outline gap-2.5"
          aria-expanded={open}
          aria-controls="map-filters"
          onClick={() => setOpen(!open)}
        >
          <Icon name="filter" size={20} />
          {t.map.filters}
          {count > 0 && <span className="min-w-6 rounded-full bg-accent text-sm leading-6 text-on-accent">{count}</span>}
        </button>
        {count > 0 && (
          <button type="button" className="min-h-11 cursor-pointer px-1 text-link underline underline-offset-[0.2em]" onClick={() => onChange(NO_FILTERS)}>
            {t.map.reset}
          </button>
        )}
      </div>

      {open && (
        <div id="map-filters" className="card grid grid-cols-2 gap-4 p-4.5">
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

          <label className="field col-span-full">
            {t.map.maxPrice} {format.price(value.maxPrice ?? highest)} {t.station.perKwh}
            <input
              type="range"
              className="border-0 bg-transparent p-0 accent-accent"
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

          <div className="col-span-full">
            <label className="check me-5">
              <input
                type="checkbox"
                checked={value.freeOnly}
                onChange={(event) => change({ freeOnly: event.target.checked })}
              />
              {t.map.freeOnly}
            </label>
            {AMENITIES.map((item) => (
              <label key={item} className="check me-5">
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
