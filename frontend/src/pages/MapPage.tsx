import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, type City, type Station } from '../api'
import { useAuth } from '../auth/AuthContext'
import { BottomSheet, type Snap } from '../components/BottomSheet'
import { CityBar, LocationError } from '../components/CityBar'
import { DataState } from '../components/DataState'
import { Icon } from '../components/Icon'
import { defaultFilters, MapFilters, matches, type Filters } from '../components/MapFilters'
import { StationCard } from '../components/StationCard'
import { StationMap } from '../components/StationMap'
import { useSettings } from '../settings/SettingsContext'
import { cityCenter, CITY_CODES, distanceKm } from '../utils/cities'
import { byDistance, nearbyStations } from '../utils/nearby'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useMedia } from '../utils/useMedia'
import { useMyLocation } from '../utils/useMyLocation'
import styles from './MapPage.module.css'

// Мапа станцій. На комп'ютері: список ліворуч, мапа праворуч на всю висоту.
// На телефоні: мапа на весь екран і висувна панель зі списком.
// Вибране місто записано в адресі (/map?city=kyiv), тож посиланням можна поділитися
export default function MapPage() {
  const { t } = useSettings()
  const format = useFormat()
  const { user } = useAuth()
  const { data, error, reload } = useApi(() => api.getStations(), [], 30_000)
  const [query, setQuery] = useSearchParams()
  const my = useMyLocation()
  const isPhone = useMedia('(max-width: 56rem)')
  const [snap, setSnap] = useState<Snap>('half')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // Поки фільтрів не чіпали, діють ті, що в налаштуваннях водія
  const [changed, setChanged] = useState<Filters | null>(null)
  const filters = useMemo(() => changed ?? defaultFilters(user), [changed, user])

  // Місто з адреси важливіше. Якщо його немає, а місце людини відоме — показуємо «біля мене»
  const cityInUrl = CITY_CODES.find((code) => code === query.get('city'))
  const city: City | null = cityInUrl ?? (my.point ? null : (user?.city ?? 'lviv'))
  // Звідки рахуємо відстань на картках: від людини або від центру міста
  const from = my.point ?? cityCenter(city ?? 'lviv')

  // useMemo: не перемальовуємо позначки, якщо ні дані, ні фільтри не змінилися
  const suitable = useMemo(
    () => (data ?? []).filter((station) => matches(station, filters)),
    [data, filters],
  )
  const near = my.point && !city ? nearbyStations(suitable, my.point) : null
  const listed = near
    ? near.stations
    : byDistance(
        suitable.filter((station) => station.city === city),
        from,
      )

  // Куди дивиться мапа. Фільтри на це не впливають, щоб вона не стрибала
  const view = useMemo(() => {
    const all = data ?? []
    if (city) {
      const points = all.filter((station) => station.city === city)
      return { key: data ? city : '', points: points.length ? points : [cityCenter(city)] }
    }
    return {
      key: data ? `near ${my.point!.lat} ${my.point!.lng}` : '',
      points: [my.point!, ...nearbyStations(all, my.point!).stations],
    }
  }, [data, city, my.point])

  function chooseCity(next: City) {
    setQuery({ city: next }, { replace: true })
    setSelectedId(null)
    listRef.current?.scrollTo(0, 0)
  }

  function chooseNearMe() {
    // Доки місце невідоме, лишаємо попереднє місто
    my.locate(() => {
      setQuery({}, { replace: true })
      setSelectedId(null)
    })
  }

  // Натиснули картку: мапа покаже станцію. Якщо на телефоні мапу закрито списком, відкриваємо її
  function selectCard(station: Station) {
    setSelectedId(station.id)
    if (snap === 'full') setSnap('half')
  }

  // Натиснули точку: підсвічуємо картку й прокручуємо список до неї
  function selectPin(station: Station) {
    if (!listed.some((item) => item.id === station.id)) {
      setQuery({ city: station.city }, { replace: true }) // точка з іншого міста
    }
    setSelectedId(station.id)
    if (snap === 'peek') setSnap('half')
    // Чекаємо, доки React домалює список
    setTimeout(() => {
      const card = document.getElementById(`station-${station.id}`)
      if (card) listRef.current?.scrollTo({ top: card.offsetTop - 12, behavior: 'smooth' })
    }, 50)
  }

  // Скільки мапи закриває панель. Розмір екрана без шапки приблизно відомий
  const screen = window.innerHeight - 73
  const padding = isPhone
    ? { top: 105, bottom: snap === 'peek' ? 72 : screen / 2 }
    : { top: 60, bottom: 0 }

  return (
    <div className={styles.screen}>
      <title>{`EVshare: ${t.pages.map}`}</title>

      <div className={styles.tools}>
        <CityBar city={city} my={my} onCity={chooseCity} onNearMe={chooseNearMe} />
        {/* Лише на телефоні */}
        <div className={styles.toggle} role="group" aria-label={t.map.view}>
          <button type="button" aria-pressed={snap !== 'full'} onClick={() => setSnap('peek')}>
            <Icon name="map" size={20} />
            {t.map.map}
          </button>
          <button type="button" aria-pressed={snap === 'full'} onClick={() => setSnap('full')}>
            <Icon name="list" size={20} />
            {t.map.list}
          </button>
        </div>
      </div>

      <BottomSheet
        snap={snap}
        onSnap={setSnap}
        scrollRef={listRef}
        title={
          <div className={styles.title}>
            <h1>{t.pages.map}</h1>
            <p aria-live="polite">{data && `${t.map.found}: ${listed.length}`}</p>
          </div>
        }
      >
        <div className={styles.list}>
          <LocationError my={my} />
          <MapFilters value={filters} onChange={setChanged} stations={data ?? []} />
          <DataState loading={!data} error={data ? null : error} onRetry={reload} />
          {near?.far && near.stations.length > 0 && <p>{t.map.farAway}</p>}
          {data && listed.length === 0 && (
            <p>{data.some((item) => !city || item.city === city) ? t.map.empty : t.map.emptyCity}</p>
          )}
          {listed.map((station) => (
            <div key={station.id} id={`station-${station.id}`}>
              <StationCard
                station={station}
                distance={`${format.distance(distanceKm(station, from))} ${my.point ? t.map.fromYou : t.map.fromCenter}`}
                selected={station.id === selectedId}
                onSelect={() => selectCard(station)}
              />
            </div>
          ))}
        </div>
      </BottomSheet>

      <div className={styles.map}>
        {/* На мапі видно станції всіх міст: можна віддалити її й перейти в інше місто */}
        <StationMap
          stations={suitable}
          view={view}
          me={my.point}
          selectedId={selectedId}
          onSelect={selectPin}
          padding={padding}
        />
      </div>
    </div>
  )
}
