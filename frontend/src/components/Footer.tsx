import { Link } from 'react-router'
import { useSettings } from '../settings/SettingsContext'
import styles from './Footer.module.css'

// Підвал: пояснення про тестові дані та посилання, яких немає в шапці
export function Footer() {
  const { t } = useSettings()

  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.row}`}>
        <p className="muted">{t.footer}</p>
        <ul className={styles.links}>
          <li><Link to="/profile">{t.pages.profile}</Link></li>
          <li><Link to="/owner">{t.pages.owner}</Link></li>
          <li><Link to="/admin">{t.pages.admin}</Link></li>
        </ul>
      </div>
    </footer>
  )
}
