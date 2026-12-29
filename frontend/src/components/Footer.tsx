import { Link } from 'react-router'
import { HOME_BY_ROLE, useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import styles from './Footer.module.css'

// Підвал: пояснення про тестові дані та посилання для поточної ролі
export function Footer() {
  const { t } = useSettings()
  const { user } = useAuth()

  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.row}`}>
        <p className="muted">{t.footer}</p>
        <ul className={styles.links}>
          <li>
            <Link to="/how-it-works">{t.pages.howItWorks}</Link>
          </li>
          {user && user.role !== 'driver' && (
            <li>
              <Link to={HOME_BY_ROLE[user.role]}>{t.pages[user.role]}</Link>
            </li>
          )}
          <li>
            <Link to={user ? '/profile' : '/login'}>{user ? t.pages.profile : t.pages.login}</Link>
          </li>
        </ul>
      </div>
    </footer>
  )
}
