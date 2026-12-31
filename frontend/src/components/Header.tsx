import { useState, type ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { Logo } from './Logo'
import { NotificationBell } from './NotificationBell'
import { UserMenu } from './UserMenu'

// Пункт меню. NavLink сам позначає посилання на поточну сторінку (aria-current)
function MenuLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      className="py-2 font-medium text-muted no-underline hover:text-ink aria-[current=page]:text-ink lg:aria-[current=page]:shadow-[0_2px_0_var(--accent)]"
    >
      {children}
    </NavLink>
  )
}

// Шапка сайту. Пункти меню залежать від ролі. На вузькому екрані меню ховається за кнопкою,
// а аватарка (або «Увійти» для гостя) видна завжди
export function Header() {
  const { t } = useSettings()
  const { user, loading } = useAuth()
  const [open, setOpen] = useState(false)

  return (
    <header className="relative z-10 border-b border-line">
      <a className="absolute start-4 top-3 z-20 rounded-lg bg-card px-4 py-2 not-focus:-translate-y-[200%]" href="#content">
        {t.nav.skip}
      </a>
      <div className="content-width flex min-h-18 items-center gap-5 max-lg:*:first:me-auto">
        <Logo />

        <nav
          id="main-menu"
          aria-label={t.nav.main}
          className={`absolute inset-x-0 top-full flex-col gap-2 border-b border-line bg-page px-5 pt-4 pb-6 lg:static lg:ms-auto lg:flex lg:flex-row lg:items-center lg:gap-7 lg:border-0 lg:p-0 ${open ? 'flex' : 'hidden'}`}
        >
          {user?.role === 'owner' && <MenuLink to="/owner">{t.pages.owner}</MenuLink>}
          {user?.role === 'admin' && <MenuLink to="/admin">{t.pages.admin}</MenuLink>}
          <MenuLink to="/map">{t.pages.map}</MenuLink>
          {user?.role === 'driver' && <MenuLink to="/bookings">{t.pages.bookings}</MenuLink>}
          <MenuLink to="/how-it-works">{t.pages.howItWorks}</MenuLink>
          {/* Хто увійшов, має налаштування в меню під аватаркою */}
          {!user && <MenuLink to="/settings">{t.pages.settings}</MenuLink>}
        </nav>

        {user && user.role !== 'admin' && <NotificationBell user={user} />}
        {user && <UserMenu user={user} />}
        {!user && !loading && (
          <Link to="/login" className="button button--outline">
            {t.pages.login}
          </Link>
        )}

        <button
          type="button"
          className="-me-2.5 cursor-pointer p-2.5 lg:hidden"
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
      </div>
    </header>
  )
}
