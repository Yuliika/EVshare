import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import { useSettings } from '../settings/SettingsContext'
import { Logo } from './Logo'
import styles from './Header.module.css'

// Шапка сайту. На вузькому екрані меню ховається за кнопкою
export function Header() {
  const { t } = useSettings()
  const [open, setOpen] = useState(false)

  return (
    <header className={styles.header}>
      <a className={styles.skip} href="#content">
        {t.nav.skip}
      </a>
      <div className={`container ${styles.row}`}>
        <Logo />

        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls="main-menu"
          aria-label={open ? t.nav.closeMenu : t.nav.openMenu}
          onClick={() => setOpen(!open)}
        >
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'}
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <nav
          id="main-menu"
          aria-label={t.nav.main}
          className={`${styles.menu} ${open ? styles.menuOpen : ''}`}
        >
          {/* NavLink сам позначає посилання на поточну сторінку */}
          <NavLink to="/map">{t.pages.map}</NavLink>
          <NavLink to="/how-it-works">{t.pages.howItWorks}</NavLink>
          <NavLink to="/bookings">{t.pages.bookings}</NavLink>
          <NavLink to="/settings">{t.pages.settings}</NavLink>
          <Link to="/login" className="button button--outline">
            {t.pages.login}
          </Link>
        </nav>
      </div>
    </header>
  )
}
