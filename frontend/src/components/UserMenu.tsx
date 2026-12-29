import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import type { User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { Avatar } from './Avatar'
import styles from './UserMenu.module.css'

// Аватарка в шапці. Натискання відкриває меню: профіль, налаштування, вихід
export function UserMenu({ user }: { user: User }) {
  const { t } = useSettings()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Поки меню відкрите, закриваємо його клавішею Escape або натисканням будь-де поза ним
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div
      ref={boxRef}
      className={styles.box}
      // Клавіша Tab вивела за межі меню — теж закриваємо
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        aria-expanded={open}
        aria-controls="user-menu"
        aria-label={`${t.nav.account}: ${user.name}`}
        onClick={() => setOpen(!open)}
      >
        <Avatar user={user} />
      </button>

      {open && (
        <div id="user-menu" className={`card ${styles.menu}`}>
          <p className={styles.who}>
            <strong>{user.name}</strong>
            <span className="muted">{t.roles[user.role]}</span>
          </p>
          <Link to="/profile" onClick={() => setOpen(false)}>
            {t.pages.profile}
          </Link>
          <Link to="/settings" onClick={() => setOpen(false)}>
            {t.pages.settings}
          </Link>
          <button
            type="button"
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
