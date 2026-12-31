import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, type User } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { ErrorText } from '../../components/DataState'
import { SaveStatus } from '../../components/SaveStatus'
import { StatusBadge } from '../../components/StatusBadge'
import { useSettings } from '../../settings/SettingsContext'
import { useAction } from '../../utils/useApi'
import { useSaver } from '../../utils/useSaver'

// Безпека: пароль і підтвердження телефону
export function SecuritySection() {
  const { user } = useAuth()
  return (
    user && (
      <>
        <PasswordForm />
        <PhoneBlock user={user} />
      </>
    )
  )
}

function PasswordForm() {
  const { t } = useSettings()
  const { busy, saved, error, send, clear } = useSaver()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const mismatch = repeat !== '' && next !== repeat

  function submit(event: FormEvent) {
    event.preventDefault()
    if (next !== repeat) return
    send(
      () => api.changePassword(current, next),
      () => {
        setCurrent('')
        setNext('')
        setRepeat('')
      },
    )
  }

  return (
    <form className="panel" onSubmit={submit} onChange={clear}>
      <h3>{t.security.password}</h3>
      <label className="field">
        {t.security.current}
        <input
          type="password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        />
      </label>
      <label className="field">
        {t.security.next}
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
        />
        <small>{t.auth.passwordHint}</small>
      </label>
      <label className="field">
        {t.security.repeat}
        <input
          type="password"
          required
          autoComplete="new-password"
          value={repeat}
          aria-invalid={mismatch}
          onChange={(event) => setRepeat(event.target.value)}
        />
      </label>
      {mismatch && <p className="font-label text-danger-text">{t.security.mismatch}</p>}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <button className="button" disabled={busy || mismatch}>
          {t.security.change}
        </button>
        <SaveStatus saved={saved} error={error} />
      </div>
      {saved && <p className="text-muted">{t.security.changed}</p>}
    </form>
  )
}

// Телефон: «надіслати» код (його видно тут же, бо це імітація SMS) і ввести його
function PhoneBlock({ user }: { user: User }) {
  const { t } = useSettings()
  const { setUser } = useAuth()
  const { busy, error, run } = useAction()
  const [sentCode, setSentCode] = useState('')
  const [code, setCode] = useState('')

  return (
    <section className="panel">
      <h3>{t.profile.phone}</h3>
      {user.phone ? (
        <p>
          <bdi dir="ltr">{user.phone}</bdi>{' '}
          <StatusBadge tone={user.phoneVerified ? 'ok' : 'warn'}>
            {user.phoneVerified ? t.security.verified : t.security.notVerified}
          </StatusBadge>
        </p>
      ) : (
        <p>
          {t.errors.phoneMissing} <Link to="/profile">{t.pages.profile}</Link>
        </p>
      )}

      {user.phone && !user.phoneVerified && (
        <>
          <div>
            <button
              type="button"
              className="button button--outline"
              disabled={busy}
              onClick={() => run(async () => setSentCode(await api.sendPhoneCode()))}
            >
              {t.security.sendCode}
            </button>
          </div>
          {sentCode && (
            <form
              className="grid gap-4.5"
              onSubmit={(event) => {
                event.preventDefault()
                run(async () => setUser(await api.verifyPhone(code)))
              }}
            >
              <p className="rounded-lg border-s-4 border-accent-2 bg-page px-4 py-3" role="status">
                {t.security.smsDemo} <strong dir="ltr" className="text-xl tracking-[0.12em]">{sentCode}</strong>
              </p>
              <label className="field">
                {t.security.code}
                <input
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
              <div>
                <button className="button" disabled={busy}>
                  {t.booking.confirm}
                </button>
              </div>
            </form>
          )}
        </>
      )}
      <ErrorText code={error} />
    </section>
  )
}
