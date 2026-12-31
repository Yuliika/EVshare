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
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.howItWorks}`}</title>
      <h1>{t.pages.howItWorks}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">{t.how.lead}</p>

      <div className="mt-8 flex flex-wrap gap-1 rounded-2xl border border-line bg-card p-1.25 sm:inline-flex" role="tablist" aria-label={t.how.audience} onKeyDown={key}>
        {TABS.map((item) => (
          <button
            key={item}
            id={`tab-${item}`}
            type="button"
            role="tab"
            className="inline-flex min-h-11.5 flex-[1_1_9rem] cursor-pointer items-center justify-center gap-2.5 rounded-xl px-3 py-1.5 font-semibold hover:bg-accent-soft aria-selected:bg-accent aria-selected:text-on-accent sm:flex-none sm:px-5"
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
        {tab === 'owner' && <p className={"mt-6 max-w-2xl text-lg text-muted"}>{t.how.ownerText}</p>}
        <ol className="my-8 grid max-w-3xl gap-5">
          {steps.map((step, index) => (
            <Reveal
              key={step.title}
              as="li"
              className="relative grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-[clamp(1rem,3vw,1.75rem)]"
            >
              {/* Пунктир від цього кроку до наступного */}
              {index < steps.length - 1 && (
                <span className="absolute start-6.25 top-1/2 -bottom-[calc(50%+1.25rem)] border-s-2 border-dashed border-control" />
              )}
              <span className="icon-box relative bg-page bg-linear-to-b from-accent-soft to-accent-soft">
                <Icon name={STEP_ICONS[tab][index]} size={26} />
              </span>
              <div className="card px-5.5 py-4.5">
                <h2 className="mb-1.5 text-[1.2rem]">{step.title}</h2>
                <p className="text-muted">{step.text}</p>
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
      <section className="mt-block">
        <h2 className="mb-7">{t.how.processTitle}</h2>
        <ol className="grid grid-cols-1 gap-7 lg:grid-cols-4 lg:gap-6">
          {t.how.process.map((step, index) => (
            <Reveal
              key={step.title}
              as="li"
              order={index}
              className="relative grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4.5 lg:block"
            >
              {/* Струм біжить до наступного вузла: на телефоні вниз, на ПК убік */}
              {index < t.how.process.length - 1 && (
                <span className="absolute start-7.5 top-18 -bottom-5 w-1 animate-run-down rounded-xs bg-dashes-y bg-size-[100%_20px] lg:start-19 lg:-end-3 lg:top-7.5 lg:bottom-auto lg:h-1 lg:w-auto lg:animate-run lg:bg-dashes-x lg:bg-size-[20px_100%] rtl:lg:[animation-direction:reverse]" />
              )}
              <span className="row-span-2 grid size-16 place-items-center rounded-full bg-accent text-on-accent">
                <Icon name={PROCESS_ICONS[index]} size={28} />
              </span>
              <h3 className="mt-1.5 mb-0.75 self-end lg:mt-4 lg:mb-1.5">{step.title}</h3>
              <p className="text-muted">{step.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="mt-block">
        <h2 className="mb-7">{t.how.statusTitle}</h2>
        <dl className="card px-5.5 py-2">
          {STATUSES.map((status) => (
            <div
              key={status}
              className="grid gap-x-4 gap-y-1 border-line py-3.5 not-first:border-t sm:grid-cols-[13rem_1fr]"
            >
              <dt>
                <StatusBadge tone={BOOKING_TONE[status]}>{t.booking.status[status]}</StatusBadge>
              </dt>
              <dd>{t.how.status[status]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-block">
        <h2 className="mb-7">{t.how.safetyTitle}</h2>
        <ul className="grid grid-cols-wide gap-x-10 gap-y-7">
          {t.how.safety.map((item, index) => (
            <Reveal
              key={item.title}
              as="li"
              order={index}
              className="grid grid-cols-[auto_1fr] gap-4.5"
            >
              <span className="icon-box">
                <Icon name={SAFETY_ICONS[index]} />
              </span>
              <div>
                <h3>{item.title}</h3>
                <p className="mt-1 text-muted">{item.text}</p>
              </div>
            </Reveal>
          ))}
        </ul>
      </section>

      <section className="mt-block">
        <h2 className="mb-7">{t.faq.title}</h2>
        <Faq items={t.faq[tab]} />
      </section>
    </div>
  )
}
