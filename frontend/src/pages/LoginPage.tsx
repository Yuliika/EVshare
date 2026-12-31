import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { api, ROLES, type Role } from '../api'
import { HOME_BY_ROLE, useAuth } from '../auth/AuthContext'
import { ErrorText } from '../components/DataState'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'
import styles from './LoginPage.module.css'

// Тестові облікові записи з database/seed.sql. Перед справжнім запуском сайту їх треба прибрати
const DEMO_PASSWORD = 'demo1234'

// Вхід і реєстрація. Режим записано в адресі: /login або /login?mode=register
export function LoginPage() {
  const { t } = useSettings()
  const { user, setUser } = useAuth()
  const location = useLocation()
  const [query, setQuery] = useSearchParams()
  const { busy, error, run } = useAction()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Роль можна підказати в адресі: /login?mode=register&role=owner
  const [role, setRole] = useState<Role>(query.get('role') === 'owner' ? 'owner' : 'driver')

  // Сторінка, з якої нас сюди відправили (див. RequireRole)
  const from = (location.state as { from?: string } | null)?.from

  // Щойно користувач увійшов — ведемо далі
  if (user) return <Navigate to={from ?? HOME_BY_ROLE[user.role]} replace />

  const isRegister = query.get('mode') === 'register'
  const title = isRegister ? t.auth.registerTitle : t.auth.loginTitle

  function submit(event: FormEvent) {
    event.preventDefault()
    run(async () =>
      setUser(
        isRegister
          ? await api.register({ name, email, password, role })
          : await api.login(email, password),
      ),
    )
  }

  return (
    <div className="container page">
      <title>{`EVshare: ${title}`}</title>
      <h1>{title}</h1>

      <div className={styles.layout}>
        <form className="card form" onSubmit={submit}>
          {isRegister && (
            <>
              <fieldset className="fieldset">
                <legend>{t.auth.role}</legend>
                <div className="row">
                  {ROLES.map((item) => (
                    <label key={item} className="check">
                      <input
                        type="radio"
                        name="role"
                        checked={role === item}
                        onChange={() => setRole(item)}
                      />
                      {t.roles[item]}
                    </label>
                  ))}
                </div>
              </fieldset>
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
            </>
          )}
          <label className="field">
            {t.auth.email}
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="field">
            {t.auth.password}
            <input
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {isRegister && <small>{t.auth.passwordHint}</small>}
          </label>
          <ErrorText code={error} />
          <div className="row">
            <button className="button" disabled={busy}>
              {isRegister ? t.auth.submitRegister : t.auth.submitLogin}
            </button>
            <button
              type="button"
              className="button button--outline"
              onClick={() =>
                setQuery(isRegister ? {} : { mode: 'register' }, {
                  replace: true,
                  state: location.state, // не губимо сторінку, куди треба повернутися
                })
              }
            >
              {isRegister ? t.auth.toLogin : t.auth.toRegister}
            </button>
          </div>
        </form>

        <section className={`card ${styles.demo}`}>
          <h2>{t.auth.demoTitle}</h2>
          <p className="muted">{t.auth.demoText}</p>
          {ROLES.map((item) => (
            <button
              key={item}
              type="button"
              className="button button--outline"
              disabled={busy}
              onClick={() =>
                run(async () => setUser(await api.login(`${item}@evshare.test`, DEMO_PASSWORD)))
              }
            >
              {t.roles[item]}
            </button>
          ))}
        </section>
      </div>
    </div>
  )
}
