// Налаштування сервера (з файлу backend/.env) і правила сервісу
import { existsSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

const BACKEND_DIR = path.resolve(import.meta.dirname, '..')
const ENV_FILE = path.join(BACKEND_DIR, '.env')
// Змінні, задані в терміналі, важливіші за файл: Node їх не перезаписує
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

const flag = z.enum(['true', 'false']).transform((value) => value === 'true')

const schema = z.object({
  PORT: z.coerce.number().int().default(8000),

  DB_SERVER: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(1433),
  DB_NAME: z.string().default('evshare_db'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),

  // Короткий секрет легко підібрати, тому сервер з ним не запуститься
  JWT_SECRET: z.string().min(32),
  JWT_LIFETIME_MINUTES: z.coerce.number().int().positive().default(720),

  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  ALLOW_ADMIN_REGISTRATION: flag.default(false),
  CHARGING_SPEED: z.coerce.number().positive().default(60),
  // Скільки хвилин простою рахуємо щонайбільше. 720 — це 12 годин, тобто авто на всю ніч.
  // Далі сервер закриває сесію сам, щоб рахунок не ріс без кінця
  IDLE_MAX_MINUTES: z.coerce.number().int().positive().default(720),
  UPLOAD_DIR: z.string().default(path.join(BACKEND_DIR, 'uploads')), // тут лежать аватарки
})

const result = schema.safeParse(process.env)
if (!result.success) {
  const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
  throw new Error(`Перевірте файл backend/.env, неправильні або порожні поля: ${names}`)
}
export const config = result.data

// ---------- Правила сервісу ----------

export const TIMEZONE = 'Europe/Kyiv' // за цим часом працюють станції
export const SLOT_MINUTES = 30 // тривалість одного слота
export const HOLD_MINUTES = 5 // скільки тримаємо непідтверджений слот
export const NO_SHOW_MINUTES = 15 // через стільки хвилин після початку слота настає неявка
export const EARLY_START_MINUTES = 15 // за скільки хвилин до слота вже можна заряджатися
export const LATE_BOOKING_MINUTES = 10 // поточний слот можна забронювати лише в перші хвилини
export const BOOKING_DAYS_AHEAD = 14 // наскільки наперед можна бронювати
export const SERVICE_FEE_PERCENT = 10 // комісія сервісу
export const OWNER_ANSWER_MINUTES = 30 // скільки власник може думати над запитом
export const GRACE_MINUTES = 10 // пільговий час простою, якщо власник не задав свого
export const OFFER_MINUTES = 10 // скільки тримаємо порт для першого в черзі
export const SLOT_WARNING_MINUTES = 10 // за скільки хвилин до кінця слота попередити водія
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const PHONE_CODE_MINUTES = 10 // скільки діє код підтвердження телефону
