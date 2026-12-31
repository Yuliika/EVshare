import { Link } from 'react-router'
import { api, type User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { LocationError } from '../components/CityBar'
import { Counter } from '../components/Counter'
import { DataState } from '../components/DataState'
import { Faq } from '../components/Faq'
import { HeroArt } from '../components/HeroArt'
import { Icon, type IconName } from '../components/Icon'
import { Reveal } from '../components/Reveal'
import { PropertyCard } from '../components/PropertyCard'
import { useSettings } from '../settings/SettingsContext'
import { cityCenter, distanceKm } from '../utils/cities'
import { byDistance, nearbyPlaces } from '../utils/nearby'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useMyLocation } from '../utils/useMyLocation'

const STEP_ICONS: IconName[] = ['search', 'calendar', 'bolt']
const OWNER_ICONS: IconName[] = ['sliders', 'check', 'wallet']

// Головна сторінка. Кожен блок — окремий компонент нижче
export function HomePage() {
  const { t } = useSettings()
  const { user } = useAuth()

  return (
    <>
      {/* React сам переносить <title> у <head> — це напис на вкладці браузера */}
      <title>{`EVshare: ${t.pages.home}`}</title>
      <Hero />
      <div className="content-width">
        <NearMe user={user} />
        <Steps />
        <Reviews />
        <OwnerInvite user={user} />
        <section className="pt-block last:pb-block">
          <h2 className="mb-7">{t.faq.title}</h2>
          <Faq items={[...t.faq.driver.slice(0, 4), t.faq.owner[0]]} />
        </section>
      </div>
    </>
  )
}

// Перший екран: заклик, ілюстрація й лічильники
function Hero() {
  const { t } = useSettings()
  const { data: stats } = useApi(() => api.getStats(), [])

  return (
    <section className="border-b border-line bg-hero">
      <div className="content-width grid min-h-[min(38rem,74vh)] grid-cols-1 items-center gap-[clamp(1.5rem,4vw,3.5rem)] py-8 *:min-w-0 lg:grid-cols-[1fr_1.1fr] lg:pt-page">
        <div>
          <h1 className="text-hero">{t.home.title}</h1>
          <p className="mt-5 mb-8 max-w-136 text-lead">{t.home.lead}</p>
          <div className="flex flex-wrap gap-3 max-xs:*:w-full">
            <Link to="/map" className="button">
              {t.home.findStation}
            </Link>
            <Link to="/how-it-works" className="button button--outline">
              {t.pages.howItWorks}
            </Link>
          </div>
        </div>
        <HeroArt />
      </div>

      {/* Числа справжні, з бази. Сервер не відповів — блок просто лишається порожнім */}
      <dl className="content-width grid min-h-26 grid-cols-3 gap-4 pb-9">
        {stats &&
          (['stations', 'cities', 'sessions'] as const).map((key) => (
            <div key={key} className="flex flex-col-reverse justify-end">
              <dt className="max-xs:text-sm max-xs:leading-[1.3]">{t.home.stats[key]}</dt>
              <dd className="text-stat leading-[1.15] font-bold tabular-nums">
                <Counter value={stats[key]} />
              </dd>
            </div>
          ))}
      </dl>
    </section>
  )
}

// Три найближчі об'єкти. Поки місце невідоме — з міста за замовчуванням
function NearMe({ user }: { user: User | null }) {
  const { t } = useSettings()
  const format = useFormat()
  const my = useMyLocation()
  const { data, error, reload } = useApi(() => api.getProperties(), [], 30_000)

  const city = user?.city ?? 'lviv'
  const from = my.point ?? cityCenter(city)
  const near = my.point ? nearbyPlaces(data ?? [], my.point) : null
  const properties = near
    ? near.places
    : byDistance(
        (data ?? []).filter((property) => property.city === city && property.stations.length > 0),
        from,
      )

  return (
    <section className="pt-block last:pb-block">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2>{t.home.nearTitle}</h2>
        <Link className="link" to={my.point ? '/map' : `/map?city=${city}`}>{t.home.allStations}</Link>
      </div>
      {!my.point && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="max-w-152 text-muted">{t.home.nearHint}</p>
          <button
            type="button"
            className="button button--outline gap-2.5"
            disabled={my.status === 'loading'}
            onClick={() => my.locate()}
          >
            <Icon name="locate" size={20} />
            {my.status === 'loading' ? t.map.locating : t.map.myLocation}
          </button>
        </div>
      )}
      <LocationError my={my} />
      {near?.far && properties.length > 0 && <p className="text-muted">{t.map.farAway}</p>}
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />
      {data && properties.length === 0 && <p>{t.map.emptyCity}</p>}
      <div className="mt-6 grid grid-cols-cards gap-5">
        {properties.slice(0, 3).map((property) => (
          <PropertyCard
            key={property.id}
            property={property}
            distance={`${format.distance(distanceKm(property, from))} ${my.point ? t.map.fromYou : t.map.fromCenter}`}
          />
        ))}
      </div>
    </section>
  )
}

function Steps() {
  const { t } = useSettings()
  return (
    <section className="pt-block last:pb-block">
      <h2 className="mb-7">{t.home.stepsTitle}</h2>
      <ol className="grid grid-cols-cards gap-8">
        {t.home.steps.map((step, index) => (
          <Reveal key={step.title} as="li" order={index} className="relative">
            {/* Пунктир до наступного кроку. На вузькому екрані кроки стоять не в ряд */}
            {index < t.home.steps.length - 1 && (
              <span className="absolute start-18 -end-3 top-6.5 hidden border-t-2 border-dashed border-control min-[60rem]:block" />
            )}
            <span className="icon-box">
              <Icon name={STEP_ICONS[index]} size={28} />
            </span>
            <h3 className="mt-4.5 mb-1.5 text-2xl">{step.title}</h3>
            <p className="text-muted">{step.text}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  )
}

// Відгуки вигадані, про це чесно сказано під ними
function Reviews() {
  const { t } = useSettings()
  return (
    <section className="pt-block last:pb-block">
      <h2 className="mb-7">{t.home.reviewsTitle}</h2>
      <div className="grid grid-cols-cards gap-5">
        {t.home.reviews.map((review, index) => (
          <Reveal key={review.name} as="figure" order={index} className="card flex flex-col justify-between gap-6 p-6">
            <blockquote className="text-lg">{review.text}</blockquote>
            <figcaption className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-art-blue font-bold" aria-hidden="true">
                {review.name[0]}
              </span>
              <span className="grid leading-[1.35]">
                <strong>{review.name}</strong>
                <span className="text-muted">
                  <bdi>{review.car}</bdi>
                </span>
              </span>
            </figcaption>
          </Reveal>
        ))}
      </div>
      <p className="text-muted mt-4 text-sm">{t.home.reviewsNote}</p>
    </section>
  )
}

// Запрошення для власників. Кнопка залежить від того, хто дивиться
function OwnerInvite({ user }: { user: User | null }) {
  const { t } = useSettings()
  return (
    <section className="mt-block grid grid-cols-1 items-center gap-x-[clamp(1.5rem,5vw,4rem)] gap-y-8 rounded-3xl border border-line bg-hero p-[clamp(1.5rem,5vw,3.25rem)] lg:grid-cols-[1.2fr_1fr]">
      <div>
        <h2>{t.home.ownerTitle}</h2>
        <p className="mt-5 mb-8 max-w-136 text-lead">{t.home.ownerText}</p>
        <div className="flex flex-wrap gap-3 max-xs:*:w-full">
          {user?.role === 'owner' && (
            <Link to="/owner" className="button">
              {t.pages.owner}
            </Link>
          )}
          {!user && (
            <Link to="/login?mode=register&role=owner" className="button">
              {t.auth.toRegister}
            </Link>
          )}
          <Link to="/how-it-works?for=owner" className="button button--outline">
            {t.home.ownerMore}
          </Link>
        </div>
      </div>
      <ul className="grid gap-4.5">
        {t.home.ownerPoints.map((point, index) => (
          <li key={point} className="grid grid-cols-[auto_1fr] items-center gap-4 font-label">
            <span className="icon-box">
              <Icon name={OWNER_ICONS[index]} />
            </span>
            {point}
          </li>
        ))}
      </ul>
    </section>
  )
}
