import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { api, type User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { ErrorText } from '../components/DataState'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'

export function ProfilePage() {
  const { user } = useAuth()
  return user && <ProfileForm user={user} />
}

// Профіль: змінити свої дані або вийти
function ProfileForm({ user }: { user: User }) {
  const { t } = useSettings()
  const { setUser, logout } = useAuth()
  const navigate = useNavigate()
  const { busy, error, run } = useAction()
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone)
  const [battery, setBattery] = useState(String(user.batteryKwh))
  const [saved, setSaved] = useState(false)

  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    run(async () => {
      setUser(await api.updateProfile({ name, phone, batteryKwh: Number(battery) }))
      setSaved(true)
    })
  }

  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.profile}`}</title>
      <h1>{t.pages.profile}</h1>
      <p className="lead">
        {user.email}. {t.profile.role}: {t.roles[user.role].toLowerCase()}.
      </p>

      <form className="card form section" onSubmit={submit} onChange={() => setSaved(false)}>
        <label className="field">
          {t.auth.name}
          <input
            required
            maxLength={60}
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="field">
          {t.profile.phone}
          <input
            type="tel"
            maxLength={20}
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        {user.role === 'driver' && (
          <label className="field">
            {t.profile.battery}
            <input
              type="number"
              required
              min="10"
              max="250"
              step="any"
              value={battery}
              onChange={(event) => setBattery(event.target.value)}
            />
            <small>{t.profile.batteryHint}</small>
          </label>
        )}
        <ErrorText code={error} />
        <div className="row">
          <button className="button" disabled={busy}>
            {t.common.save}
          </button>
          <button
            type="button"
            className="button button--outline"
            onClick={async () => {
              await logout()
              navigate('/')
            }}
          >
            {t.auth.logout}
          </button>
          <span role="status">{saved && <StatusBadge tone="ok">{t.common.saved}</StatusBadge>}</span>
        </div>
      </form>
    </div>
  )
}
