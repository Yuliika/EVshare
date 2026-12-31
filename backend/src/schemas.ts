// Перевірка даних, які надсилає сайт. Якщо щось не так, сервер відповідає 422
import { z } from 'zod'
import { CITIES } from './cities.js'
import { invalidData } from './errors.js'

// Перевіряє дані за схемою. У відповідь називаємо лише поля: самі значення
// (наприклад, пароль) туди не потрапляють
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const fields = result.error.issues.map((issue) => String(issue.path.at(-1) ?? 'body'))
  throw invalidData(`Перевірте поля: ${fields.join(', ')}`)
}

const text = (max: number) => z.string().trim().max(max)
const filled = (max: number) => z.string().trim().min(1).max(max)
const time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/)
const day = z.number().int().min(0).max(6)
const price = z.number().min(0.01).max(100)
const id = z.number().int().max(2_147_483_647)

const role = z.enum(['driver', 'owner', 'admin'])
export const connectorType = z.enum(['Type 1', 'Type 2', 'CCS2', 'CHAdeMO', 'GB/T'])
export const city = z.enum(CITIES)

// ---------- Адреса запиту: /stations/5?city=kyiv ----------

export const idParam = z.object({ id: z.coerce.number().pipe(id) })

export const stationsQuery = z.object({
  city: city.optional(),
  connectorType: connectorType.optional(),
  minPower: z.coerce.number().min(0).default(0),
  maxPrice: z.coerce.number().positive().optional(),
  freeOnly: z.stringbool().default(false),
})

export const slotsQuery = z.object({ connectorId: z.coerce.number().pipe(id), date: z.iso.date() })

// ---------- Вхід і профіль ----------

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().max(255),
  password: z.string().max(200),
})

export const registerBody = z.object({
  name: filled(60),
  email: z.string().trim().toLowerCase().max(255).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/),
  password: z.string().min(8).max(72),
  role,
})

// optional: поле можна не надсилати, і воно не зміниться.
// nullable: можна надіслати null, тобто «не вказано»
export const profileBody = z.object({
  name: filled(60),
  phone: text(20).optional(),
  batteryKwh: z.number().min(10).max(250),
  carBrand: text(40).optional(),
  carModel: text(40).optional(),
  connectorType: connectorType.nullable().optional(),
  maxPowerKw: z.number().min(1).max(400).nullable().optional(),
})

const notificationCode = z.enum([
  // водієві
  'charge80', 'charge100', 'interrupted', 'tenMinutes', 'requestApproved', 'requestRejected',
  // власникові
  'newRequest', 'carConnected', 'chargingFinished', 'fundsCredited',
])
export type NotificationCode = z.infer<typeof notificationCode>

export const notificationSettings = z.object({
  push: z.boolean().default(true),
  sms: z.boolean().default(false),
  muted: z.array(notificationCode).max(10).default([]), // про що не повідомляти
})

// Зручності станції. Такі самі прапорці має і фільтр на мапі
export const stationFilters = z.object({
  parking: z.boolean().default(false),
  gated: z.boolean().default(false),
  guarded: z.boolean().default(false),
  alwaysOpen: z.boolean().default(false),
})

export const settingsBody = z.object({
  language: z.enum(['uk', 'en', 'pl', 'de', 'fr', 'es', 'zh', 'ar']).optional(),
  theme: z.enum(['light', 'dark', 'auto']).optional(),
  routeApp: z.enum(['google', 'waze', 'apple']).optional(),
  city: city.optional(),
  notifications: notificationSettings.optional(),
  defaultFilters: stationFilters.optional(),
  connectorType: connectorType.nullable().optional(),
  maxPowerKw: z.number().min(1).max(400).nullable().optional(),
})

export const passwordBody = z.object({ current: z.string().max(200), new: z.string().min(8).max(72) })
export const phoneCodeBody = z.object({ code: z.string().max(10) })

// ---------- Оплата ----------

const cardBrand = z.enum(['Visa', 'Mastercard'])

// Повного номера картки тут немає навмисно: сервер його не приймає
export const cardBody = z.object({ brand: cardBrand, last4: z.string().regex(/^[0-9]{4}$/) })
export const topUpBody = z.object({ amount: z.number().min(10).max(10_000), cardId: id })
export const autoPayBody = z.object({ autoPay: z.boolean(), source: z.string().max(10) })

export const paymentSettings = z.object({
  autoPay: z.boolean().default(true),
  source: z.string().default('balance'), // "balance" або номер картки зі списку
  cards: z.array(z.object({ id: z.number(), brand: cardBrand, last4: z.string() })).default([]),
})
export type PaymentSettings = z.infer<typeof paymentSettings>

// ---------- Станції ----------

const dayHours = z.object({ day, open: time, close: time })
export type DayHours = z.infer<typeof dayHours>

export const tariffBody = z.object({
  pricePerKwh: price,
  schedule: z.object({ days: z.array(day), open: time, close: time }),
})
export type Tariff = z.infer<typeof tariffBody>

export const stationBody = tariffBody.extend({
  name: filled(60),
  address: filled(120),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  city: city.nullable().optional(), // не вказали — візьмемо найближче до точки
  connectors: z
    .array(z.object({ type: connectorType, powerKw: z.number().positive().max(400) }))
    .min(1)
    .max(50),
})

export const stationSettingsBody = z.object({
  pricePerKwh: price,
  sessionFee: z.number().min(0).max(1000),
  idleFee: z.number().min(0).max(100),
  hours: z.array(dayHours).min(1).max(7),
  accessInstructions: text(500),
  gateCode: text(20),
  bookingMode: z.enum(['instant', 'manual']),
  powerLimitKw: z.number().min(1).max(400).nullable(),
  hasParking: z.boolean(),
  isGated: z.boolean(),
  isGuarded: z.boolean(),
})

// ---------- Бронювання й зарядка ----------

export const bookingBody = z.object({
  stationId: id,
  connectorId: id,
  start: z.iso.datetime({ offset: true }).transform((value) => new Date(value)), // час із поясом
})
export const sessionBody = z.object({ bookingId: id })
