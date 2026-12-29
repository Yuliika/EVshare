import { Link } from 'react-router'
import type { BookingStatus } from '../api'
import { useAuth } from '../auth/AuthContext'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { BOOKING_TONE } from './BookingsPage'
import styles from './HowItWorksPage.module.css'

const STATUSES: BookingStatus[] = ['pending', 'requested', 'confirmed', 'completed', 'noShow']

// «Як це працює»: пояснення для водіїв і власників
export function HowItWorksPage() {
  const { t } = useSettings()
  const { user } = useAuth()

  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.howItWorks}`}</title>
      <h1>{t.pages.howItWorks}</h1>
      <p className="lead">{t.how.lead}</p>

      <section className="section">
        <h2>{t.how.driverTitle}</h2>
        <ol className={styles.steps}>
          {t.how.driverSteps.map((step, index) => (
            <li key={index}>
              <span className={styles.number} aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <h3>{step.title}</h3>
                <p className="muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="section">
        <h2>{t.how.statusTitle}</h2>
        <dl className={styles.statuses}>
          {STATUSES.map((status) => (
            <div key={status}>
              <dt>
                <StatusBadge tone={BOOKING_TONE[status]}>{t.booking.status[status]}</StatusBadge>
              </dt>
              <dd>{t.how.status[status]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="section">
        <h2>{t.how.ownerTitle}</h2>
        <p className={`muted ${styles.owner}`}>{t.how.ownerText}</p>
        <Link to={user ? '/map' : '/login?mode=register'} className="button">
          {user ? t.home.findStation : t.auth.toRegister}
        </Link>
      </section>
    </div>
  )
}
