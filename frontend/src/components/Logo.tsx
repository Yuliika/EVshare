import { Link } from 'react-router'
import styles from './Logo.module.css'

// Логотип-посилання на головну
export function Logo() {
  return (
    <Link to="/" className={styles.logo}>
      <svg viewBox="0 0 20 24" width="18" height="22" aria-hidden="true">
        <path d="M12 0 1 14h7L7 24l12-15h-8z" fill="var(--ok)" />
      </svg>
      EVshare
    </Link>
  )
}
