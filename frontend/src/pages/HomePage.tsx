import { Link } from 'react-router'
import { api } from '../api'
import { useAuth } from '../auth/AuthContext'
import { CityScheme } from '../components/CityScheme'
import { DataState } from '../components/DataState'
import { StationCard } from '../components/StationCard'
import { useSettings } from '../settings/SettingsContext'
import { countFree } from '../utils/stations'
import { useApi } from '../utils/useApi'
import styles from './HomePage.module.css'

// Головна сторінка
export function HomePage() {
  const { t } = useSettings()
  const { user } = useAuth()
  const { data: stations, error, reload } = useApi(() => api.getStations(), [], 30_000)
  // Три станції, де є хоча б один вільний конектор
  const freeStations = (stations ?? []).filter((station) => countFree(station) > 0).slice(0, 3)

  return (
    <div className="container">
      {/* React сам переносить <title> у <head> — це напис на вкладці браузера */}
      <title>{`EVshare: ${t.pages.home}`}</title>

      {/* Перший екран */}
      <section className={styles.hero}>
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
        <div>
          <CityScheme stations={stations ?? []} />
          <p className={`muted ${styles.note}`}>{t.home.schemeNote}</p>
        </div>
      </section>

      {/* Вільні станції */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>{t.home.freeNow}</h2>
          <Link to="/map">{t.home.allStations}</Link>
        </div>
        <DataState loading={!stations} error={stations ? null : error} onRetry={reload} />
        <div className={styles.cards}>
          {freeStations.map((station) => (
            <StationCard key={station.id} station={station} />
          ))}
        </div>
      </section>

      {/* Три кроки */}
      <section className={styles.section}>
        <h2>{t.home.stepsTitle}</h2>
        <ol className={styles.steps}>
          {t.home.steps.map((step, index) => (
            <li key={index}>
              <span className={styles.number} aria-hidden="true">
                {index + 1}
              </span>
              <h3>{step.title}</h3>
              <p className="muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Запрошення для власників станцій; водієві й адміністратору воно ні до чого */}
      {(!user || user.role === 'owner') && (
        <section className={`${styles.section} ${styles.owner}`}>
          <div>
            <h2>{t.home.ownerTitle}</h2>
            <p className="muted">{t.home.ownerText}</p>
          </div>
          <Link to="/owner" className="button button--outline">
            {t.pages.owner}
          </Link>
        </section>
      )}
    </div>
  )
}
