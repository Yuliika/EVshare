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
import { StationCard } from '../components/StationCard'
import { useSettings } from '../settings/SettingsContext'
import { cityCenter, distanceKm } from '../utils/cities'
import { byDistance, nearbyStations } from '../utils/nearby'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useMyLocation } from '../utils/useMyLocation'
import styles from './HomePage.module.css'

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
      <div className="container">
        <NearMe user={user} />
        <Steps />
        <Reviews />
        <OwnerInvite user={user} />
        <section className={styles.section}>
          <h2>{t.faq.title}</h2>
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
    <section className={styles.hero}>
      <div className={`container ${styles.heroRow}`}>
        <div>
          <h1>{t.home.title}</h1>
          <p className={styles.lead}>{t.home.lead}</p>
          <div className={styles.actions}>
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
      <dl className={`container ${styles.stats}`}>
        {stats &&
          (['stations', 'cities', 'sessions'] as const).map((key) => (
            <div key={key}>
              <dt>{t.home.stats[key]}</dt>
              <dd>
                <Counter value={stats[key]} />
              </dd>
            </div>
          ))}
      </dl>
    </section>
  )
}

// Три найближчі станції. Поки місце невідоме — з міста за замовчуванням
function NearMe({ user }: { user: User | null }) {
  const { t } = useSettings()
  const format = useFormat()
  const my = useMyLocation()
  const { data, error, reload } = useApi(() => api.getStations(), [], 30_000)

  const city = user?.city ?? 'lviv'
  const from = my.point ?? cityCenter(city)
  const near = my.point ? nearbyStations(data ?? [], my.point) : null
  const stations = near
    ? near.stations
    : byDistance(
        (data ?? []).filter((station) => station.city === city),
        from,
      )

  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2>{t.home.nearTitle}</h2>
        <Link className="link" to={my.point ? '/map' : `/map?city=${city}`}>{t.home.allStations}</Link>
      </div>
      {!my.point && (
        <div className={styles.locate}>
          <p className="muted">{t.home.nearHint}</p>
          <button
            type="button"
            className="button button--outline"
            disabled={my.status === 'loading'}
            onClick={() => my.locate()}
          >
            <Icon name="locate" size={20} />
            {my.status === 'loading' ? t.map.locating : t.map.myLocation}
          </button>
        </div>
      )}
      <LocationError my={my} />
      {near?.far && stations.length > 0 && <p className="muted">{t.map.farAway}</p>}
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />
      {data && stations.length === 0 && <p>{t.map.emptyCity}</p>}
      <div className={styles.cards}>
        {stations.slice(0, 3).map((station) => (
          <StationCard
            key={station.id}
            station={station}
            distance={`${format.distance(distanceKm(station, from))} ${my.point ? t.map.fromYou : t.map.fromCenter}`}
          />
        ))}
      </div>
    </section>
  )
}

function Steps() {
  const { t } = useSettings()
  return (
    <section className={styles.section}>
      <h2>{t.home.stepsTitle}</h2>
      <ol className={styles.steps}>
        {t.home.steps.map((step, index) => (
          <Reveal key={step.title} as="li" order={index}>
            <span className="icon-box">
              <Icon name={STEP_ICONS[index]} size={28} />
            </span>
            <h3>{step.title}</h3>
            <p className="muted">{step.text}</p>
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
    <section className={styles.section}>
      <h2>{t.home.reviewsTitle}</h2>
      <div className={styles.reviews}>
        {t.home.reviews.map((review, index) => (
          <Reveal key={review.name} as="figure" order={index} className={`card ${styles.review}`}>
            <blockquote>{review.text}</blockquote>
            <figcaption>
              <span className={styles.face} aria-hidden="true">
                {review.name[0]}
              </span>
              <span>
                <strong>{review.name}</strong>
                <span className="muted">
                  <bdi>{review.car}</bdi>
                </span>
              </span>
            </figcaption>
          </Reveal>
        ))}
      </div>
      <p className={`muted ${styles.note}`}>{t.home.reviewsNote}</p>
    </section>
  )
}

// Запрошення для власників. Кнопка залежить від того, хто дивиться
function OwnerInvite({ user }: { user: User | null }) {
  const { t } = useSettings()
  return (
    <section className={styles.owner}>
      <div>
        <h2>{t.home.ownerTitle}</h2>
        <p className={styles.lead}>{t.home.ownerText}</p>
        <div className={styles.actions}>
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
      <ul className={styles.points}>
        {t.home.ownerPoints.map((point, index) => (
          <li key={point}>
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
