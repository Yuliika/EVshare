import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, type City, type Property } from '../api'
import { useAuth } from '../auth/AuthContext'
import { BottomSheet, type Snap } from '../components/BottomSheet'
import { CityBar, LocationError } from '../components/CityBar'
import { DataState } from '../components/DataState'
import { Icon } from '../components/Icon'
import { applyFilters, defaultFilters, MapFilters, type Filters } from '../components/MapFilters'
import { PropertyCard } from '../components/PropertyCard'
import { PropertyMap } from '../components/PropertyMap'
import { useSettings } from '../settings/SettingsContext'
import { cityCenter, CITY_CODES, distanceKm } from '../utils/cities'
import { byDistance, nearbyPlaces } from '../utils/nearby'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useMedia } from '../utils/useMedia'
import { useMyLocation } from '../utils/useMyLocation'

// Перемикач «Мапа / Список» на телефоні
const VIEW_BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[11px] px-4.5 font-semibold aria-pressed:bg-accent aria-pressed:text-on-accent'

// Мапа об'єктів. На комп'ютері: список ліворуч, мапа праворуч на всю висоту.
// На телефоні: мапа на весь екран і висувна панель зі списком.
// Вибране місто записано в адресі (/map?city=kyiv), тож посиланням можна поділитися
export default function MapPage() {
  const { t } = useSettings()
  const format = useFormat()
  const { user } = useAuth()
  const { data, error, reload } = useApi(() => api.getProperties(), [], 30_000)
  const [query, setQuery] = useSearchParams()
  const my = useMyLocation()
  const isPhone = useMedia('(width < 56rem)')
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
    () => applyFilters(data ?? [], filters),
    [data, filters],
  )
  const near = my.point && !city ? nearbyPlaces(suitable, my.point) : null
  const listed = near
    ? near.places
    : byDistance(
        suitable.filter((property) => property.city === city),
        from,
      )

  // Куди дивиться мапа. Фільтри на це не впливають, щоб вона не стрибала
  const view = useMemo(() => {
    const all = data ?? []
    if (city) {
      const points = all.filter((property) => property.city === city)
      return { key: data ? city : '', points: points.length ? points : [cityCenter(city)] }
    }
    return {
      key: data ? `near ${my.point!.lat} ${my.point!.lng}` : '',
      points: [my.point!, ...nearbyPlaces(all, my.point!).places],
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

  // Натиснули картку: відкривається список місць, а мапа показує об'єкт.
  // Повторне натискання згортає список. Якщо на телефоні мапу закрито списком, відкриваємо її
  function selectCard(property: Property) {
    setSelectedId(property.id === selectedId ? null : property.id)
    if (snap === 'full') setSnap('half')
  }

  // Натиснули точку: відкриваємо картку з місцями й прокручуємо список до неї
  function selectPin(property: Property) {
    if (!listed.some((item) => item.id === property.id)) {
      setQuery({ city: property.city }, { replace: true }) // точка з іншого міста
    }
    setSelectedId(property.id)
    if (snap === 'peek') setSnap('half')
    // Чекаємо, доки React домалює список
    setTimeout(() => {
      const card = document.getElementById(`property-${property.id}`)
      if (card) listRef.current?.scrollTo({ top: card.offsetTop - 12, behavior: 'smooth' })
    }, 50)
  }

  // Скільки мапи закриває панель. Розмір екрана без шапки приблизно відомий
  const screen = window.innerHeight - 73
  const padding = isPhone
    ? { top: 105, bottom: snap === 'peek' ? 72 : screen / 2 }
    : { top: 60, bottom: 0 }

  return (
    <div className="relative isolate h-[calc(100dvh-4.5rem-1px)] min-h-96 overflow-hidden lg:grid lg:grid-cols-[minmax(24rem,31rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <title>{`EVshare: ${t.pages.map}`}</title>

      <div className="pointer-events-none absolute inset-x-3 top-3 z-3 flex flex-col gap-2.5 *:pointer-events-auto lg:start-[calc(clamp(24rem,31rem,50%)+0.9rem)] lg:end-3.5 lg:top-3.5 lg:flex-row">
        <CityBar city={city} my={my} onCity={chooseCity} onNearMe={chooseNearMe} />
        {/* Лише на телефоні */}
        <div className="flex self-center rounded-card border border-control bg-card p-0.75 lg:hidden" role="group" aria-label={t.map.view}>
          <button type="button" className={VIEW_BUTTON} aria-pressed={snap !== 'full'} onClick={() => setSnap('peek')}>
            <Icon name="map" size={20} />
            {t.map.map}
          </button>
          <button type="button" className={VIEW_BUTTON} aria-pressed={snap === 'full'} onClick={() => setSnap('full')}>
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
          <div className="lg:px-5 lg:pt-6 lg:pb-2">
            <h1 className="text-4xl max-lg:sr-only">{t.pages.map}</h1>
            <p className="text-lg font-title lg:mt-1.5 lg:text-base lg:font-normal lg:text-muted" aria-live="polite">{data && `${t.map.found}: ${listed.length}`}</p>
          </div>
        }
      >
        <div className="grid gap-4 px-4 pt-1 pb-6 lg:px-5 lg:pt-3">
          <LocationError my={my} />
          <MapFilters value={filters} onChange={setChanged} properties={data ?? []} />
          <DataState loading={!data} error={data ? null : error} onRetry={reload} />
          {near?.far && near.places.length > 0 && <p>{t.map.farAway}</p>}
          {data && listed.length === 0 && (
            <p>{data.some((item) => !city || item.city === city) ? t.map.empty : t.map.emptyCity}</p>
          )}
          {listed.map((property) => (
            <div key={property.id} id={`property-${property.id}`}>
              <PropertyCard
                property={property}
                distance={`${format.distance(distanceKm(property, from))} ${my.point ? t.map.fromYou : t.map.fromCenter}`}
                selected={property.id === selectedId}
                onSelect={() => selectCard(property)}
              />
            </div>
          ))}
        </div>
      </BottomSheet>

      <div className="h-full min-w-0">
        {/* На мапі видно об'єкти всіх міст: можна віддалити її й перейти в інше місто */}
        <PropertyMap
          properties={suitable}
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
