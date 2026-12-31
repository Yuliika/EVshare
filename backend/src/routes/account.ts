// Налаштування користувача: вибір мови й теми, пароль, телефон, аватарка, сповіщення
import { randomBytes, randomInt } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import express, { Router, type RequestHandler } from 'express'
import multer from 'multer'
import { addMinutes, clock } from '../clock.js'
import { AVATAR_MAX_BYTES, config, PHONE_CODE_MINUTES } from '../config.js'
import { lock, query, transaction, update, type Values } from '../db.js'
import { AppError } from '../errors.js'
import { findUser, stationMap, type EventLog, type User } from '../models.js'
import { log } from '../rules.js'
import { parse, passwordBody, phoneCodeBody, settingsBody } from '../schemas.js'
import { auth, checkPassword, currentUser, hashPassword } from '../security.js'
import { stationName, userView } from '../views.js'
import { tokenView } from './auth.js'

export const accountRoutes = Router()
accountRoutes.use(auth())

// Зберігає зміни й повертає вже оновленого користувача
async function save(user: User, changes: Values) {
  await update(null, 'users', user.id, changes)
  return userView((await findUser(null, user.id))!)
}

// Змінює лише надіслані поля
accountRoutes.put('/settings', async (req, res) => {
  const data = parse(settingsBody, req.body)
  const changes: Values = {}
  if (data.language !== undefined) changes.language = data.language
  if (data.theme !== undefined) changes.theme = data.theme
  if (data.routeApp !== undefined) changes.route_app = data.routeApp
  if (data.city !== undefined) changes.city = data.city
  if (data.notifications) changes.notifications = JSON.stringify(data.notifications)
  if (data.defaultFilters) changes.default_filters = JSON.stringify(data.defaultFilters)
  if (data.connectorType !== undefined) changes.connector_type = data.connectorType
  if (data.maxPowerKw !== undefined) changes.max_power_kw = data.maxPowerKw
  res.json(await save(currentUser(res), changes))
})

// ---------- Безпека ----------

// Після зміни пароля старі токени не діють, тож повертаємо новий
accountRoutes.post('/password', async (req, res) => {
  const user = currentUser(res)
  const data = parse(passwordBody, req.body)
  if (!(await checkPassword(data.current, user.password_hash))) {
    throw new AppError(409, 'wrongPassword', 'Поточний пароль неправильний')
  }
  const password_hash = await hashPassword(data.new)
  await transaction(async (tx) => {
    await update(tx, 'users', user.id, { password_hash })
    await log(tx, 'password_changed', { user_id: user.id })
  })
  res.json(tokenView({ ...user, password_hash }))
})

// Імітація SMS: код повертаємо у відповіді, а сайт показує його як повідомлення
accountRoutes.post('/phone/code', async (_req, res) => {
  const user = currentUser(res)
  if (user.phone.replace(/\D/g, '').length < 10) {
    throw new AppError(422, 'phoneMissing', 'Спершу вкажіть номер телефону')
  }
  const code = String(randomInt(1_000_000)).padStart(6, '0')
  await update(null, 'users', user.id, {
    phone_code: code,
    phone_code_expires_at: addMinutes(clock.now(), PHONE_CODE_MINUTES),
  })
  res.json({ code })
})

accountRoutes.post('/phone/verify', async (req, res) => {
  const user = currentUser(res)
  const { code } = parse(phoneCodeBody, req.body)
  const valid = user.phone_code && user.phone_code_expires_at! > clock.now()
  if (!valid || code !== user.phone_code) {
    throw new AppError(422, 'badCode', 'Код неправильний або застарів')
  }
  res.json(await save(user, { phone_verified: true, phone_code: null }))
})

// ---------- Аватарка ----------

// Сайт надсилає сам файл як тіло запиту. Звичайну форму з файлом (multipart/form-data)
// теж приймаємо, її розбирає multer. Обидва зупиняються, щойно файл перевищив 2 МБ
const readRaw = express.raw({ type: () => true, limit: AVATAR_MAX_BYTES })
const readForm = multer({ storage: multer.memoryStorage(), limits: { fileSize: AVATAR_MAX_BYTES } }).single('avatar')
const readImage: RequestHandler = (req, res, next) =>
  (req.is('multipart/form-data') ? readForm : readRaw)(req, res, next)

// Визначає формат за першими байтами: назві файлу вірити не можна
function imageExtension(content: Buffer): string {
  if (content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg'
  if (content.subarray(0, 8).equals(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'))) return 'png'
  if (content.toString('latin1', 0, 4) === 'RIFF' && content.toString('latin1', 8, 12) === 'WEBP') return 'webp'
  throw new AppError(422, 'badImage', 'Потрібне зображення JPG, PNG або WebP')
}

async function replaceAvatar(user: User, avatar: string | null) {
  const view = await save(user, { avatar })
  // Старий файл прибираємо, лише коли база вже запам'ятала новий
  if (user.avatar) await rm(path.join(config.UPLOAD_DIR, user.avatar), { force: true })
  return view
}

accountRoutes.put('/avatar', readImage, async (req, res) => {
  const body: unknown = req.file?.buffer ?? req.body
  const content = Buffer.isBuffer(body) ? body : Buffer.alloc(0)
  // Назву вигадуємо самі: чужа могла б вказати на іншу папку
  const name = `${randomBytes(16).toString('hex')}.${imageExtension(content)}`
  await writeFile(path.join(config.UPLOAD_DIR, name), content)
  res.json(await replaceAvatar(currentUser(res), name))
})

accountRoutes.delete('/avatar', async (_req, res) => {
  res.json(await replaceAvatar(currentUser(res), null))
})

// ---------- Сповіщення ----------

async function notificationViews(events: EventLog[]) {
  const stations = await stationMap(null, events.map((event) => event.station_id))
  return events.map((event) => {
    const station = stations.get(event.station_id ?? 0)
    return {
      id: event.id,
      code: event.code,
      channels: event.channels!.split(','),
      station: station ? stationName(station) : null,
      bookingId: event.booking_id,
      amount: event.amount,
      createdAt: event.created_at,
    }
  })
}

accountRoutes.get('/notifications', async (_req, res) => {
  const events = await query<EventLog>(
    null,
    `SELECT TOP 10 * FROM event_logs WHERE event_type = 'notification' AND user_id = @user ORDER BY id DESC`,
    { user: currentUser(res).id },
  )
  res.json(await notificationViews(events))
})

// Віддає ще не показані сповіщення й одразу позначає їх показаними
accountRoutes.post('/notifications/new', async (_req, res) => {
  const user = currentUser(res).id
  const events = await transaction(async (tx) => {
    await lock(tx, 'users', user) // дві відкриті вкладки не покажуть одне й те саме двічі
    const fresh = await query<EventLog>(
      tx,
      `SELECT * FROM event_logs
       WHERE event_type = 'notification' AND user_id = @user AND resolved_at IS NULL ORDER BY id`,
      { user },
    )
    for (const event of fresh) await update(tx, 'event_logs', event.id, { resolved_at: clock.now() })
    return fresh
  })
  res.json(await notificationViews(events))
})
