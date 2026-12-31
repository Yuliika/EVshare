// Сповіщення водіям і власникам.
// Справжніх push і SMS немає, це імітація: сервер записує сповіщення в журнал подій,
// а сайт забирає нові й показує їх на екрані. Текст сайт пише сам, мовою користувача
import { clock } from './clock.js'
import { insert, one, type Tx } from './db.js'
import type { Booking, User } from './models.js'
import { notificationSettings, type NotificationCode } from './schemas.js'

// Додає сповіщення, якщо користувач його не вимкнув
export async function notify(
  tx: Tx,
  user: User,
  code: NotificationCode,
  booking: Booking,
  amount: number | null = null,
) {
  const wanted = notificationSettings.parse(JSON.parse(user.notifications))
  const channels: string[] = []
  if (wanted.push) channels.push('push')
  if (wanted.sms && user.phone_verified) channels.push('sms') // SMS — лише на підтверджений номер
  if (!channels.length || wanted.muted.includes(code)) return
  await insert(tx, 'event_logs', {
    event_type: 'notification',
    code,
    user_id: user.id,
    station_id: booking.station_id,
    connector_number: booking.connector_number,
    booking_id: booking.id,
    created_at: clock.now(),
    channels: channels.join(','),
    amount,
  })
}

// Те саме, але не більше одного разу на бронювання: планувальник перевіряє кожні 5 секунд
export async function notifyOnce(tx: Tx, user: User, code: NotificationCode, booking: Booking) {
  const already = await one(
    tx,
    `SELECT TOP 1 id FROM event_logs
     WHERE event_type = 'notification' AND code = @code AND user_id = @user AND booking_id = @booking`,
    { code, user: user.id, booking: booking.id },
  )
  if (!already) await notify(tx, user, code, booking)
}
