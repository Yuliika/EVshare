// Сповіщення водіям і власникам.
// Справжніх push і SMS немає, це імітація: сервер записує сповіщення в таблицю notifications,
// а сайт показує їх у дзвіночку та в кутку екрана
import { clock } from './clock.js'
import { insert, one, type Tx } from './db.js'
import type { User } from './models.js'
import { notificationSettings, type NotificationCode } from './schemas.js'

// Тексти українською. Іншими мовами сайт складає сповіщення сам, за його типом
const TEXTS: Record<NotificationCode, string> = {
  bookingConfirmed: 'Бронювання підтверджено',
  requestApproved: 'Власник підтвердив бронювання',
  requestRejected: 'Власник відхилив запит або не встиг відповісти',
  chargingStarted: 'Зарядка почалася',
  tenMinutes: 'До кінця слота лишилося 10 хвилин',
  charge80: 'Зарядка досягла 80%',
  charge100: 'Зарядку завершено, батарея 100%',
  freeSpot: 'Звільніть місце: скоро почнеться плата за простій',
  idleStarted: 'Почалася плата за простій, за хвилину',
  spotReleased: 'Власник звільнив місце, сесію закрито',
  interrupted: 'Сесію перервано через несправність',
  queueTurn: 'Ваша черга: порт звільнився, забронюйте його за 10 хвилин',
  newRequest: 'Нове бронювання на станції',
  carConnected: 'Авто під’єднано',
  chargingFinished: 'Зарядку завершено, місце вільне',
  fundsCredited: 'Кошти зараховано',
}

// Чого стосується сповіщення. Бронювання підходить сюди як є
interface About {
  id?: number // номер бронювання
  station_id: number
}

interface Options {
  amount?: number
  // Людина щойно зробила це сама й бачить результат на екрані:
  // запис лишиться в дзвіночку, але в кутку екрана не з'явиться
  own?: boolean
}

// Додає сповіщення, якщо користувач його не вимкнув
export async function notify(tx: Tx, user: User, code: NotificationCode, about: About, options: Options = {}) {
  const wanted = notificationSettings.parse(JSON.parse(user.notifications))
  const channels: string[] = []
  if (wanted.push) channels.push('push')
  if (wanted.sms && user.phone_verified) channels.push('sms') // SMS — лише на підтверджений номер
  if (!channels.length || wanted.muted.includes(code)) return

  const place = await one<{ name: string; spot: string }>(
    tx,
    `SELECT p.name_uk AS name, s.spot_number AS spot
     FROM charging_stations AS s JOIN properties AS p ON p.id = s.property_id WHERE s.id = @id`,
    { id: about.station_id },
  )
  const amount = options.amount ?? null
  const text = [TEXTS[code], `${place!.name}, місце ${place!.spot}`, amount !== null && `${amount.toFixed(2)} ₴`]
  const now = clock.now()
  await insert(tx, 'notifications', {
    user_id: user.id,
    type: code,
    text: text.filter(Boolean).join('. '),
    created_at: now,
    station_id: about.station_id,
    booking_id: about.id ?? null,
    amount,
    channels: channels.join(','),
    shown_at: options.own ? now : null,
  })
}

// Те саме, але не більше одного разу на бронювання: планувальник перевіряє кожні 5 секунд
export async function notifyOnce(
  tx: Tx,
  user: User,
  code: NotificationCode,
  booking: Required<About>,
  options?: Options,
) {
  const already = await one(
    tx,
    'SELECT TOP 1 id FROM notifications WHERE type = @code AND user_id = @user AND booking_id = @booking',
    { code, user: user.id, booking: booking.id },
  )
  if (!already) await notify(tx, user, code, booking, options)
}
