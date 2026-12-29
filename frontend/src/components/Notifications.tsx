import { useEffect, useRef, useState } from 'react'
import { api, type Notification } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import styles from './Notifications.module.css'

const CHECK_MS = 5_000 // як часто питаємо сервер
const SHOW_MS = 9_000 // скільки повідомлення лишається на екрані

// Сповіщення в кутку екрана. Імітує push і SMS: справжніх повідомлень не надсилаємо
export function Notifications() {
  const { t } = useSettings()
  const { user, refreshUser } = useAuth()
  const describe = useDescribe()
  const [items, setItems] = useState<Notification[]>([])
  const describeRef = useRef(describe)
  describeRef.current = describe

  useEffect(() => {
    setItems([])
    if (!user) return
    let stopped = false
    const timers: number[] = []

    async function check() {
      try {
        const news = await api.takeNewNotifications()
        if (stopped || !news.length) return
        setItems((old) => [...old, ...news].slice(-4))
        refreshUser() // міг змінитися баланс
        timers.push(
          window.setTimeout(
            () => setItems((old) => old.filter((item) => !news.includes(item))),
            SHOW_MS,
          ),
        )
        // Вкладка схована, а браузер дозволяє — показуємо справжнє сповіщення системи
        if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
          for (const item of news.filter((one) => one.channels.includes('push'))) {
            try {
              new Notification('EVshare', { body: describeRef.current(item) })
            } catch {
              // Деякі телефони не дозволяють таких сповіщень: вистачить повідомлення на сторінці
            }
          }
        }
      } catch {
        // Немає зв'язку: спробуємо наступного разу
      }
    }

    // Невелика затримка: у режимі розробки React запускає цей код двічі,
    // і перший запуск не повинен забрати сповіщення, яких ніхто не побачить
    timers.push(window.setTimeout(check, 200))
    const interval = setInterval(check, CHECK_MS)
    return () => {
      stopped = true
      clearInterval(interval)
      timers.forEach(clearTimeout)
    }
  }, [user?.id])

  return (
    <div className={styles.list} role="status" aria-label={t.settings.sections.notifications}>
      {items.flatMap((item) =>
        item.channels.map((channel) => (
          <div key={`${item.id}-${channel}`} className={`card ${styles.item}`}>
            <div>
              <p className={styles.channel}>
                {channel === 'sms' ? (
                  <>
                    {t.notifications.smsTo} <bdi dir="ltr">{user?.phone}</bdi>
                  </>
                ) : (
                  'EVshare'
                )}
              </p>
              <p>{describe(item)}</p>
            </div>
            <button
              type="button"
              className={styles.close}
              aria-label={t.common.close}
              onClick={() => setItems(items.filter((other) => other !== item))}
            >
              ×
            </button>
          </div>
        )),
      )}
    </div>
  )
}

// Текст сповіщення: «Зарядку завершено. Левова брама. 120,00 ₴»
export function useDescribe() {
  const { t, local } = useSettings()
  const format = useFormat()
  return (item: Notification) =>
    [
      t.notifications.codes[item.code],
      item.station && local(item.station),
      item.amount !== null && format.money(item.amount),
    ]
      .filter(Boolean)
      .join('. ')
}
