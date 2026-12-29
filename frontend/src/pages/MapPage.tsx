import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AMENITIES, api, CONNECTOR_TYPES, type Amenity, type ConnectorType, type User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { DataState } from '../components/DataState'
import { StationCard } from '../components/StationCard'
import { StationMap } from '../components/StationMap'
import { useSettings } from '../settings/SettingsContext'
import { isNearCity } from '../utils/cities'
import { countFree } from '../utils/stations'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import styles from './MapPage.module.css'

const POWERS = [22, 50, 100]
const NO_FILTERS = {
  type: '' as ConnectorType | '',
  power: 0,
  maxPrice: null as number | null, // null — будь-яка ціна
  freeOnly: false,
  amenities: [] as Amenity[],
}

// Водієві одразу підставляємо фільтри з його налаштувань
function defaultFilters(user: User | null): typeof NO_FILTERS {
  if (user?.role !== 'driver') return NO_FILTERS
  return {
    ...NO_FILTERS,
    type: user.connectorType ?? '',
    amenities: AMENITIES.filter((item) => user.defaultFilters[item]),
  }
}

// Карта станцій: фільтри, список і карта
export default function MapPage() {
  const { t, local } = useSettings()
  const format = useFormat()
  const { data, error, reload } = useApi(() => api.getStations(), [], 30_000)
  const { user } = useAuth()
  const [changed, setChanged] = useState<typeof NO_FILTERS | null>(null)
  // Поки фільтрів не чіпали, діють ті, що за замовчуванням
  const filters = useMemo(() => changed ?? defaultFilters(user), [changed, user])
  const city = user?.city ?? 'lviv'
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const change = (part: Partial<typeof NO_FILTERS>) => setChanged({ ...filters, ...part })

  const all = data ?? []
  const prices = all.map((station) => station.pricePerKwh)
  const lowest = Math.floor(Math.min(...prices, 100))
  const highest = Math.ceil(Math.max(...prices, 0))

  // useMemo: не перемальовуємо позначки, якщо ні дані, ні фільтри не змінилися
  const stations = useMemo(
    () =>
      (data ?? []).filter(
        (station) =>
          station.pricePerKwh <= (filters.maxPrice ?? Infinity) &&
          filters.amenities.every((item) => station.amenities[item]) &&
          // Усі умови має виконувати один і той самий конектор
          station.connectors.some(
            (connector) =>
              (!filters.type || connector.type === filters.type) &&
              connector.powerKw >= filters.power &&
              (!filters.freeOnly || connector.status === 'free'),
          ),
      ),
    [data, filters],
  )
  const selected = stations.find((station) => station.id === selectedId)

  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.map}`}</title>
      <h1>{t.pages.map}</h1>
      <p className="lead">{t.map.lead}</p>

      <div className={`card ${styles.filters}`} role="group" aria-label={t.map.filters}>
        <label className="field">
          {t.map.connector}
          <select
            value={filters.type}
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
            value={filters.power}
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

        <label className="field">
          {t.map.maxPrice} {format.price(filters.maxPrice ?? highest)} {t.station.perKwh}
          <input
            type="range"
            min={lowest}
            max={highest}
            step={0.5}
            value={filters.maxPrice ?? highest}
            onChange={(event) => {
              const price = Number(event.target.value)
              change({ maxPrice: price >= highest ? null : price })
            }}
          />
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={filters.freeOnly}
            onChange={(event) => change({ freeOnly: event.target.checked })}
          />
          {t.map.freeOnly}
        </label>

        {AMENITIES.map((item) => (
          <label key={item} className="check">
            <input
              type="checkbox"
              checked={filters.amenities.includes(item)}
              onChange={(event) =>
                change({
                  amenities: event.target.checked
                    ? [...filters.amenities, item]
                    : filters.amenities.filter((other) => other !== item),
                })
              }
            />
            {t.amenities[item]}
          </label>
        ))}

        <button type="button" className="button button--outline" onClick={() => setChanged(NO_FILTERS)}>
          {t.map.reset}
        </button>
      </div>

      <p className={styles.count} aria-live="polite">
        {data && `${t.map.found}: ${stations.length}`}
      </p>
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />

      <div className={styles.layout}>
        <div className={styles.list}>
          {data && !data.some((station) => isNearCity(city, station)) && (
            <p>{t.map.emptyCity}</p>
          )}
          {data && stations.length === 0 && <p>{t.map.empty}</p>}
          {stations.map((station) => (
            <div key={station.id} className={station.id === selectedId ? styles.selected : ''}>
              <StationCard station={station} />
            </div>
          ))}
        </div>

        <div className={styles.mapColumn}>
          <div className={styles.mapBox}>
            {/* key: коли користувач завантажився і його місто інше, карта відкривається наново */}
            <StationMap
              key={city}
              stations={stations}
              city={city}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </div>
          <div className={`card ${styles.details}`} aria-live="polite">
            {selected ? (
              <>
                <div>
                  <h3>{local(selected.name)}</h3>
                  <p className="muted">
                    {t.station.free} {countFree(selected)} {t.station.of}{' '}
                    {selected.connectors.length}, {format.price(selected.pricePerKwh)}{' '}
                    {t.station.perKwh}
                  </p>
                </div>
                <Link to={`/stations/${selected.id}`} className="button">
                  {t.home.openStation}
                </Link>
              </>
            ) : (
              <p className="muted">{t.map.choose}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
