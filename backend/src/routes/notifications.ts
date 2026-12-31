// Дзвіночок у шапці: список сповіщень і позначка «прочитано»
import { Router } from 'express'
import { one, query, type Tx } from '../db.js'
import { notFound } from '../errors.js'
import { stationMap, type Notification } from '../models.js'
import { idParam, parse } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { stationName } from '../views.js'

export const notificationRoutes = Router()
notificationRoutes.use(auth())

export async function notificationViews(tx: Tx, items: Notification[]) {
  const stations = await stationMap(tx, items.map((item) => item.station_id))
  return items.map((item) => {
    const station = stations.get(item.station_id ?? 0)
    return {
      id: item.id,
      code: item.type,
      text: item.text,
      read: item.is_read,
      channels: item.channels.split(','),
      station: station ? stationName(station) : null,
      bookingId: item.booking_id,
      amount: item.amount,
      createdAt: item.created_at,
    }
  })
}

// Останні 30 сповіщень і скільки всього непрочитаних
notificationRoutes.get('/', async (_req, res) => {
  const user = currentUser(res).id
  const items = await query<Notification>(
    null,
    'SELECT TOP 30 * FROM notifications WHERE user_id = @user ORDER BY id DESC',
    { user },
  )
  const unread = await one<{ count: number }>(
    null,
    'SELECT COUNT(*) AS [count] FROM notifications WHERE user_id = @user AND is_read = 0',
    { user },
  )
  res.json({ unread: unread!.count, items: await notificationViews(null, items) })
})

// Має стояти вище за /:id/read
notificationRoutes.patch('/read-all', async (_req, res) => {
  await query(null, 'UPDATE notifications SET is_read = 1 WHERE user_id = @user AND is_read = 0', {
    user: currentUser(res).id,
  })
  res.json({ unread: 0 })
})

notificationRoutes.patch('/:id/read', async (req, res) => {
  const { id } = parse(idParam, req.params)
  // Чуже сповіщення «не існує»: умова user_id його просто не знайде
  const item = await one<Notification>(
    null,
    'UPDATE notifications SET is_read = 1 OUTPUT INSERTED.* WHERE id = @id AND user_id = @user',
    { id, user: currentUser(res).id },
  )
  if (!item) throw notFound()
  res.json((await notificationViews(null, [item]))[0])
})
