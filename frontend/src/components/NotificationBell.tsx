import { useNavigate } from 'react-router'
import { api, type Notification, type User } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { usePopup } from '../utils/usePopup'
import { Icon } from './Icon'
import { useDescribe } from './Notifications'

// Куди веде сповіщення
function target(item: Notification, user: User) {
  if (user.role === 'owner') return '/owner'
  // Черга й відхилені запити — у списку бронювань, решта — на сторінці зарядки
  if (!item.bookingId || item.code === 'queueTurn' || item.code === 'requestRejected') return '/bookings'
  return `/charging/${item.bookingId}`
}

// Дзвіночок у шапці: скільки непрочитаних і список останніх сповіщень
export function NotificationBell({ user }: { user: User }) {
  const { t } = useSettings()
  const format = useFormat()
  const describe = useDescribe()
  const navigate = useNavigate()
  const { open, setOpen, boxProps, buttonRef } = usePopup()
  const { data, reload } = useApi(() => api.getNotifications(), [user.id], 5_000)
  const unread = data?.unread ?? 0

  async function follow(item: Notification) {
    setOpen(false)
    navigate(target(item, user))
    if (!item.read) await api.readNotification(item.id).then(reload, () => {})
  }

  return (
    <div {...boxProps} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-accent-soft aria-expanded:bg-accent-soft"
        aria-expanded={open}
        aria-controls="bell-menu"
        aria-label={`${t.settings.sections.notifications}. ${t.notifications.unread}: ${unread}`}
        onClick={() => setOpen(!open)}
      >
        <Icon name="bell" />
        {unread > 0 && <span className="absolute end-0 top-0 min-w-5 rounded-full bg-danger px-1.25 text-center text-xs leading-5 font-bold text-on-bright">{unread > 99 ? '99+' : unread}</span>}
      </button>

      {open && (
        <div id="bell-menu" className="card fixed inset-x-3 top-19 z-20 max-h-[min(30rem,75vh)] overflow-y-auto shadow-pop sm:absolute sm:start-auto sm:end-0 sm:top-[calc(100%+0.6rem)] sm:w-92">
          <div className="sticky top-0 flex min-h-13 items-center justify-between gap-4 border-b border-line bg-card px-4 py-1">
            <strong>{t.settings.sections.notifications}</strong>
            {unread > 0 && (
              <button
                type="button"
                className="min-h-11 cursor-pointer text-link"
                onClick={() => api.readAllNotifications().then(reload, () => {})}
              >
                {t.notifications.readAll}
              </button>
            )}
          </div>
          {data?.items.length === 0 && <p className="p-4 text-muted">{t.notifications.empty}</p>}
          <ul>
            {data?.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`grid w-full cursor-pointer gap-0.5 border-s-4 border-b border-b-line px-4 py-3 text-start hover:bg-accent-soft ${item.read ? 'border-s-transparent' : 'border-s-accent font-semibold'}`}
                  onClick={() => follow(item)}
                >
                  {!item.read && <span className="sr-only">{t.notifications.isNew}: </span>}
                  <span>{describe(item)}</span>
                  <small className="font-normal text-muted">{format.dateTime(item.createdAt)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
