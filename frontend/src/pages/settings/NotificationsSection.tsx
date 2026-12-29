import { useState } from 'react'
import { Link } from 'react-router'
import { api, DRIVER_EVENTS, OWNER_EVENTS, type NotificationSettings } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { useDescribe } from '../../components/Notifications'
import { SaveStatus } from '../../components/SaveStatus'
import { Switch } from '../../components/Switch'
import { useSettings } from '../../settings/SettingsContext'
import { useApi } from '../../utils/useApi'
import { useFormat } from '../../utils/useFormat'
import { useSaver } from '../../utils/useSaver'
import styles from './SettingsPage.module.css'

const EVENTS = { driver: DRIVER_EVENTS, owner: OWNER_EVENTS, admin: [] }

// Сповіщення: куди надсилати, про що, і останні десять
export function NotificationsSection() {
  const { t } = useSettings()
  const { user } = useAuth()
  const { saved, error, save, busy } = useSaver()
  if (!user) return null

  const { notifications } = user
  const events = EVENTS[user.role]
  const change = (part: Partial<NotificationSettings>) =>
    save({ notifications: { ...notifications, ...part } })

  return (
    <>
      <div className={`card ${styles.block}`}>
        <h3>{t.notifications.channels}</h3>
        <div>
          <Switch
            label={t.notifications.push}
            hint={t.notifications.pushHint}
            checked={notifications.push}
            disabled={busy}
            onChange={(push) => change({ push })}
          />
          <Switch
            label={t.notifications.sms}
            hint={user.phoneVerified ? t.notifications.smsHint : t.notifications.smsNeedsPhone}
            checked={notifications.sms && user.phoneVerified}
            disabled={busy || !user.phoneVerified}
            onChange={(sms) => change({ sms })}
          />
        </div>
        {!user.phoneVerified && (
          <Link to="/settings?section=security">{t.security.verifyLink}</Link>
        )}
        {notifications.push && <BrowserPermission />}
      </div>

      {events.length > 0 && (
        <div className={`card ${styles.block}`}>
          <h3>{t.notifications.events}</h3>
          <div>
            {events.map((code) => (
              <Switch
                key={code}
                label={t.notifications.codes[code]}
                checked={!notifications.muted.includes(code)}
                disabled={busy}
                onChange={(on) =>
                  change({
                    muted: on
                      ? notifications.muted.filter((item) => item !== code)
                      : [...notifications.muted, code],
                  })
                }
              />
            ))}
          </div>
        </div>
      )}
      <SaveStatus saved={saved} error={error} />
      {events.length > 0 && <History />}
    </>
  )
}

// Дозвіл браузера показувати сповіщення, коли відкрито іншу вкладку
function BrowserPermission() {
  const { t } = useSettings()
  const supported = 'Notification' in window
  const [permission, setPermission] = useState(supported ? Notification.permission : 'granted')

  if (permission === 'granted') return null
  if (permission === 'denied') return <p className="muted">{t.notifications.blocked}</p>
  return (
    <div>
      <button
        type="button"
        className="button button--outline"
        onClick={async () => setPermission(await Notification.requestPermission())}
      >
        {t.notifications.allow}
      </button>
    </div>
  )
}

function History() {
  const { t } = useSettings()
  const format = useFormat()
  const describe = useDescribe()
  const { data } = useApi(() => api.getNotifications(), [], 10_000)

  return (
    <div className={`card ${styles.block}`}>
      <h3>{t.notifications.history}</h3>
      {data?.length === 0 && <p className="muted">{t.notifications.empty}</p>}
      <ul>
        {data?.map((item) => (
          <li key={item.id} className={styles.item}>
            <span>{describe(item)}</span>
            <span className="muted">{format.dateTime(item.createdAt)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
