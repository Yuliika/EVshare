import { Link } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { CITY_CODES } from '../utils/cities'
import styles from './Footer.module.css'
import { Logo } from './Logo'

// Низ сторінки: про сервіс, посилання для поточної ролі, міста
export function Footer() {
  const { t } = useSettings()
  const { user } = useAuth()

  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.columns}`}>
        <div className={styles.about}>
          <Logo />
          <p>{t.footer.about}</p>
        </div>

        <nav aria-labelledby="footer-service">
          <h2 id="footer-service">{t.footer.service}</h2>
          <ul>
            <li>
              <Link to="/map">{t.pages.map}</Link>
            </li>
            <li>
              <Link to="/how-it-works">{t.pages.howItWorks}</Link>
            </li>
            {user && (
              <li>
                <Link to={HOME_BY_ROLE[user.role]}>
                  {user.role === 'driver' ? t.pages.bookings : t.pages[user.role]}
                </Link>
              </li>
            )}
            <li>
              <Link to={user ? '/profile' : '/login'}>{user ? t.pages.profile : t.pages.login}</Link>
            </li>
            <li>
              <Link to="/settings">{t.pages.settings}</Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-cities">
          <h2 id="footer-cities">{t.footer.cities}</h2>
          <ul className={styles.cities}>
            {CITY_CODES.map((city) => (
              <li key={city}>
                <Link to={`/map?city=${city}`}>{t.settings.cities[city]}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className={`container ${styles.note}`}>{t.footer.note}</p>
    </footer>
  )
}
