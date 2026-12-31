import { Link, useNavigate } from 'react-router'
import type { User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { usePopup } from '../utils/usePopup'
import { Avatar } from './Avatar'

const ITEM =
  'cursor-pointer rounded-lg px-3 py-2.5 text-start text-ink no-underline hover:bg-accent-soft'

// Аватарка в шапці. Натискання відкриває меню: профіль, налаштування, вихід
export function UserMenu({ user }: { user: User }) {
  const { t } = useSettings()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const { open, setOpen, boxProps, buttonRef } = usePopup()

  return (
    <div {...boxProps} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="block cursor-pointer rounded-full hover:ring-3 hover:ring-accent-2 aria-expanded:ring-3 aria-expanded:ring-accent-2"
        aria-expanded={open}
        aria-controls="user-menu"
        aria-label={`${t.nav.account}: ${user.name}`}
        onClick={() => setOpen(!open)}
      >
        <Avatar user={user} />
      </button>

      {open && (
        <div id="user-menu" className="card absolute end-0 top-[calc(100%+0.6rem)] z-20 grid min-w-56 p-2 shadow-pop">
          <p className="mb-1.5 grid border-b border-line px-3 pt-2 pb-3 wrap-anywhere">
            <strong>{user.name}</strong>
            <span className="text-muted">{t.roles[user.role]}</span>
          </p>
          <Link to="/profile" className={ITEM} onClick={() => setOpen(false)}>
            {t.pages.profile}
          </Link>
          <Link to="/settings" className={ITEM} onClick={() => setOpen(false)}>
            {t.pages.settings}
          </Link>
          <button
            type="button"
            className={ITEM}
            onClick={async () => {
              await logout()
              navigate('/')
            }}
          >
            {t.auth.logout}
          </button>
        </div>
      )}
    </div>
  )
}
