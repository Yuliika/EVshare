// Збирає сервер: перевірки, адреси запитів, відповіді про помилки
import { mkdirSync } from 'node:fs'
import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { MulterError } from 'multer'
import { config } from './config.js'
import { isConnectionError } from './db.js'
import { AppError, invalidData } from './errors.js'
import { accountRoutes } from './routes/account.js'
import { adminRoutes } from './routes/admin.js'
import { authRoutes } from './routes/auth.js'
import { bookingRoutes } from './routes/bookings.js'
import { notificationRoutes } from './routes/notifications.js'
import { ownerPropertyRoutes } from './routes/ownerProperties.js'
import { ownerRoutes } from './routes/owner.js'
import { paymentRoutes } from './routes/payments.js'
import { propertyRoutes } from './routes/properties.js'
import { sessionRoutes } from './routes/sessions.js'
import { stationRoutes } from './routes/stations.js'
import { waitlistRoutes } from './routes/waitlist.js'

export const app = express()
app.disable('x-powered-by')

// CORS: браузер дозволить звертатися до сервера лише сайтам із цього списку
app.use(
  cors({
    origin: config.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }),
)
app.use(express.json())

app.use('/api/auth', authRoutes)
app.use('/api/account', accountRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/properties', propertyRoutes)
app.use('/api/waitlist', waitlistRoutes)
app.use('/api/stations', stationRoutes)
app.use('/api/bookings', bookingRoutes)
app.use('/api/sessions', sessionRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/owner/properties', ownerPropertyRoutes)
app.use('/api/owner', ownerRoutes)
app.use('/api/admin', adminRoutes)

// Проста перевірка, що сервер запущено
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' })
})

// Аватарки віддаємо як звичайні файли: /uploads/назва.png
mkdirSync(config.UPLOAD_DIR, { recursive: true })
app.use('/uploads', express.static(config.UPLOAD_DIR, { index: false }))

app.use((_req, res) => {
  res.status(404).json({ detail: 'Not Found' })
})

// Будь-яку помилку перетворює на зрозумілу сайту: {"code": "...", "message": "..."}
function toAppError(error: any): AppError {
  if (error instanceof AppError) return error
  const tooBig = error instanceof MulterError ? error.code === 'LIMIT_FILE_SIZE' : error?.type === 'entity.too.large'
  if (tooBig) return new AppError(413, 'fileTooBig', 'Файл більший за 2 МБ')
  // Запит неможливо прочитати, наприклад зламаний JSON
  if (error instanceof MulterError || (error?.status >= 400 && error.status < 500)) return invalidData()
  if (isConnectionError(error)) {
    console.error('База даних не відповідає:', error.message)
    return new AppError(503, 'serverDown', 'База даних не відповідає')
  }
  console.error(error)
  return new AppError(500, 'unknown', 'Помилка сервера')
}

// Express упізнає обробник помилок за чотирма параметрами, тому _next прибирати не можна
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, code, message } = toAppError(error)
  res.status(status).json({ code, message })
}
app.use(handleError)
