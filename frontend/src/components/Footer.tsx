import { Link } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { CITY_CODES } from '../utils/cities'
import { Logo } from './Logo'

const LINK = 'link text-muted no-underline hover:text-ink hover:underline'

// Низ сторінки: про сервіс, посилання для поточної ролі, міста
export function Footer() {
  const { t } = useSettings()
  const { user } = useAuth()

  return (
    <footer className="border-t border-line bg-card">
      <div className="content-width grid grid-cols-[1fr_1.3fr] gap-x-[clamp(1.5rem,5vw,4rem)] gap-y-8 pt-[clamp(2.25rem,5vw,3.5rem)] pb-8 md:grid-cols-[1.6fr_1fr_1.4fr]">
        <div className="max-md:col-span-full">
          <Logo />
          <p className="mt-3 max-w-88 text-muted">{t.footer.about}</p>
        </div>

        <nav aria-labelledby="footer-service">
          <h2 id="footer-service" className="mb-2 text-base tracking-normal">{t.footer.service}</h2>
          <ul>
            <li>
              <Link className={LINK} to="/map">{t.pages.map}</Link>
            </li>
            <li>
              <Link className={LINK} to="/how-it-works">{t.pages.howItWorks}</Link>
            </li>
            {user && (
              <li>
                <Link className={LINK} to={HOME_BY_ROLE[user.role]}>
                  {user.role === 'driver' ? t.pages.bookings : t.pages[user.role]}
                </Link>
              </li>
            )}
            <li>
              <Link className={LINK} to={user ? '/profile' : '/login'}>{user ? t.pages.profile : t.pages.login}</Link>
            </li>
            <li>
              <Link className={LINK} to="/settings">{t.pages.settings}</Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-cities">
          <h2 id="footer-cities" className="mb-2 text-base tracking-normal">{t.footer.cities}</h2>
          <ul className="grid gap-x-3 min-[22rem]:grid-cols-2 md:gap-x-6">
            {CITY_CODES.map((city) => (
              <li key={city}>
                <Link className={LINK} to={`/map?city=${city}`}>{t.settings.cities[city]}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="content-width border-t border-line py-4.5 text-sm text-muted">{t.footer.note}</p>
    </footer>
  )
}
