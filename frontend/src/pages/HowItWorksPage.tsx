import type { KeyboardEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { BookingStatus } from '../api'
import { useAuth } from '../auth/AuthContext'
import { Faq } from '../components/Faq'
import { Icon, type IconName } from '../components/Icon'
import { Reveal } from '../components/Reveal'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { BOOKING_TONE } from './BookingsPage'
import styles from './HowItWorksPage.module.css'

const TABS = ['driver', 'owner'] as const
type Tab = (typeof TABS)[number]

const STATUSES: BookingStatus[] = ['pending', 'requested', 'confirmed', 'completed', 'noShow']
const STEP_ICONS: Record<Tab, IconName[]> = {
  driver: ['search', 'calendar', 'check', 'bolt', 'receipt'],
  owner: ['pin', 'sliders', 'calendar', 'wallet'],
}
const PROCESS_ICONS: IconName[] = ['clock', 'check', 'bolt', 'card']
const SAFETY_ICONS: IconName[] = ['card', 'tag', 'lock', 'shield']

// «Як це працює»: дві вкладки, для водія й для власника.
// Вкладку записано в адресі (?for=owner), тож на неї можна дати посилання
export function HowItWorksPage() {
  const { t } = useSettings()
  const { user } = useAuth()
  const [query, setQuery] = useSearchParams()
  // Без підказки в адресі власник одразу бачить свою вкладку
  const asked = query.get('for') ?? user?.role
  const tab: Tab = asked === 'owner' ? 'owner' : 'driver'
  const steps = tab === 'owner' ? t.how.ownerSteps : t.how.driverSteps

  const open = (next: Tab) => setQuery({ for: next }, { replace: true })

  // Стрілки ліворуч і праворуч перемикають вкладки
  function key(event: KeyboardEvent) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const next = tab === 'driver' ? 'owner' : 'driver'
    open(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.howItWorks}`}</title>
      <h1>{t.pages.howItWorks}</h1>
      <p className="lead">{t.how.lead}</p>

      <div className={styles.tabs} role="tablist" aria-label={t.how.audience} onKeyDown={key}>
        {TABS.map((item) => (
          <button
            key={item}
            id={`tab-${item}`}
            type="button"
            role="tab"
            aria-selected={item === tab}
            aria-controls="how-panel"
            tabIndex={item === tab ? 0 : -1}
            onClick={() => open(item)}
          >
            <Icon name={item === 'driver' ? 'user' : 'plug'} size={20} />
            {item === 'driver' ? t.how.driverTitle : t.how.ownerTitle}
          </button>
        ))}
      </div>

      {/* key: на новій вкладці кроки з'являються заново */}
      <div key={tab} id="how-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'owner' && <p className={`lead ${styles.ownerLead}`}>{t.how.ownerText}</p>}
        <ol className={styles.steps}>
          {steps.map((step, index) => (
            <Reveal key={step.title} as="li">
              <span className={`icon-box ${styles.icon}`}>
                <Icon name={STEP_ICONS[tab][index]} size={26} />
              </span>
              <div className="card">
                <h2>{step.title}</h2>
                <p className="muted">{step.text}</p>
              </div>
            </Reveal>
          ))}
        </ol>
        <Link
          to={tab === 'driver' ? '/map' : user?.role === 'owner' ? '/owner' : '/login?mode=register&role=owner'}
          className="button"
          hidden={tab === 'owner' && !!user && user.role !== 'owner'}
        >
          {tab === 'driver'
            ? t.home.findStation
            : user?.role === 'owner'
              ? t.pages.owner
              : t.auth.toRegister}
        </Link>
      </div>

      {/* Схема процесу: чотири вузли, з'єднані лінією */}
      <section className={styles.section}>
        <h2>{t.how.processTitle}</h2>
        <ol className={styles.process}>
          {t.how.process.map((step, index) => (
            <Reveal key={step.title} as="li" order={index}>
              <span className={styles.node}>
                <Icon name={PROCESS_ICONS[index]} size={28} />
              </span>
              <h3>{step.title}</h3>
              <p className="muted">{step.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className={styles.section}>
        <h2>{t.how.statusTitle}</h2>
        <dl className={`card ${styles.statuses}`}>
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

      <section className={styles.section}>
        <h2>{t.how.safetyTitle}</h2>
        <ul className={styles.safety}>
          {t.how.safety.map((item, index) => (
            <Reveal key={item.title} as="li" order={index}>
              <span className="icon-box">
                <Icon name={SAFETY_ICONS[index]} />
              </span>
              <div>
                <h3>{item.title}</h3>
                <p className="muted">{item.text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <section className={styles.section}>
        <h2>{t.faq.title}</h2>
        <Faq items={t.faq[tab]} />
      </section>
    </div>
  )
}
