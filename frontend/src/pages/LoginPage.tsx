import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { api, ROLES, type Role } from '../api'
import { HOME_BY_ROLE, useAuth } from '../auth/AuthContext'
import { ErrorText } from '../components/DataState'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'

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
    <div className="content-width py-page">
      <title>{`EVshare: ${title}`}</title>
      <h1>{title}</h1>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <form className="card grid max-w-2xl gap-5 p-panel" onSubmit={submit}>
          {isRegister && (
            <>
              <fieldset className="grid min-w-0 gap-3">
                <legend className="mb-2 font-label">{t.auth.role}</legend>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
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
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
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

        <section className="card grid gap-3.5 p-6">
          <h2 className="text-xl">{t.auth.demoTitle}</h2>
          <p className="text-muted">{t.auth.demoText}</p>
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
