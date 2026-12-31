import type { ComponentType } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { Role } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { Loading } from '../../components/DataState'
import { useSettings } from '../../settings/SettingsContext'
import { CarSection } from './CarSection'
import { FiltersSection } from './FiltersSection'
import { GeneralSection } from './GeneralSection'
import { NotificationsSection } from './NotificationsSection'
import { PaymentSection } from './PaymentSection'
import { SecuritySection } from './SecuritySection'
import { StationsSection } from './StationsSection'

type SectionId =
  | 'general'
  | 'notifications'
  | 'security'
  | 'car'
  | 'filters'
  | 'payment'
  | 'stations'

interface Section {
  id: SectionId
  icon: string // малюнок 24×24: команди для <path>
  roles: (Role | 'guest')[] // хто бачить розділ
  content: ComponentType
}

// Щоб додати розділ, допишіть його сюди й назву — у словники (settings.sections)
const SECTIONS: Section[] = [
  {
    id: 'general',
    icon: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
    roles: ['guest', 'driver', 'owner', 'admin'],
    content: GeneralSection,
  },
  {
    id: 'notifications',
    icon: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
    // Адміністраторові система поки нічого не надсилає, але канали він може вибрати
    roles: ['driver', 'owner', 'admin'],
    content: NotificationsSection,
  },
  {
    id: 'security',
    icon: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
    roles: ['driver', 'owner', 'admin'],
    content: SecuritySection,
  },
  {
    id: 'car',
    icon: 'M3 16v-4l2-5h12l3 5v4zM7 16v2M17 16v2M3 12h17',
    roles: ['driver'],
    content: CarSection,
  },
  { id: 'filters', icon: 'M4 5h16l-6 8v6l-4-2v-4z', roles: ['driver'], content: FiltersSection },
  { id: 'payment', icon: 'M3 6h18v12H3zM3 10h18M6 15h4', roles: ['driver'], content: PaymentSection },
  { id: 'stations', icon: 'M13 3 5 14h6l-1 7 9-12h-6z', roles: ['owner'], content: StationsSection },
]

// Налаштування. На комп'ютері розділи ліворуч, а вміст праворуч.
// На телефоні спершу видно список розділів, а вибраний відкривається на весь екран.
// Розділ записано в адресі (?section=...), тож працює кнопка «Назад»
export function SettingsPage() {
  const { t } = useSettings()
  const { user, loading } = useAuth()
  const [query] = useSearchParams()

  if (loading) return <Loading />

  const sections = SECTIONS.filter((section) => section.roles.includes(user?.role ?? 'guest'))
  const chosen = sections.find((section) => section.id === query.get('section'))
  const current = chosen ?? sections[0]
  const Content = current.content

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.settings}`}</title>
      <h1 className={chosen ? 'max-lg:hidden' : ''}>{t.pages.settings}</h1>

      <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:mt-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className={`lg:sticky lg:top-4 ${chosen ? 'max-lg:hidden' : ''}`}>
          <nav className="card grid gap-0.5 p-2" aria-label={t.pages.settings}>
            {sections.map((section) => (
              <Link
                key={section.id}
                to={`/settings?section=${section.id}`}
                className={`flex min-h-13.5 items-center gap-3 rounded-[9px] px-3 py-2 text-ink no-underline after:ms-auto after:size-2 after:rotate-45 after:border-t-2 after:border-e-2 after:border-control hover:bg-accent-soft lg:min-h-11.5 lg:after:hidden rtl:after:-rotate-45 ${section === current ? 'lg:bg-accent-soft lg:font-semibold' : ''}`}
                aria-current={section === current ? 'page' : undefined}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  className={`flex-none text-muted ${section === current ? 'lg:text-accent' : ''}`}
                  aria-hidden="true"
                >
                  <path
                    d={section.icon}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                {t.settings.sections[section.id]}
              </Link>
            ))}
          </nav>
          {!user && (
            <p className="mt-4 text-muted">
              {t.settings.guest} <Link to="/login">{t.pages.login}</Link>
            </p>
          )}
        </div>

        <section className={`min-w-0 ${chosen ? '' : 'max-lg:hidden'}`} aria-labelledby="section-title">
          <Link to="/settings" className="link mb-4 lg:hidden">
            {t.settings.allSections}
          </Link>
          <h2 id="section-title" className="mb-5">{t.settings.sections[current.id]}</h2>
          {/* key: інший користувач — інші поля форм */}
          <Content key={user?.id} />
        </section>
      </div>
    </div>
  )
}
