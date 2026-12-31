import { Link } from 'react-router'
import { api, type Session } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { useAction } from '../utils/useApi'
import { ErrorText } from './DataState'

// «Оплатити»: для зарядок, за які гроші не списалися автоматично
export function PayButton({
  session,
  onPaid,
}: {
  session: Session
  onPaid: (session: Session) => void
}) {
  const { t } = useSettings()
  const { refreshUser } = useAuth()
  const { busy, error, run } = useAction()

  return (
    <>
      <button
        type="button"
        className="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            onPaid(await api.paySession(session.id))
            refreshUser() // змінився баланс
          })
        }
      >
        {t.payment.pay}
      </button>
      {error === 'notEnoughMoney' ? (
        <p className="font-label text-danger-text" role="alert">
          {t.errors.notEnoughMoney}{' '}
          <Link to="/settings?section=payment">{t.payment.topUp}</Link>
        </p>
      ) : (
        <ErrorText code={error} />
      )}
    </>
  )
}
