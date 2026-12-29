// Тимчасова «база даних» у браузері (localStorage).
// На етапі 3 цей файл стане непотрібним: дані житимуть у MySQL
import { createSeed } from './seed'
import { settle } from './logic'
import { ApiError, type IncidentCode, type LocalText, type Payout, type Role, type Schedule, type User, type ConnectorType, type BookingStatus } from './types'

export interface StoredUser extends User {
  password: string // лише для тестових даних! Сервер зберігатиме хеш, а не сам пароль
}

export interface StoredConnector {
  id: number
  type: ConnectorType
  powerKw: number
}

export interface StoredStation {
  id: number
  ownerId: number
  name: LocalText
  address: LocalText
  lat: number
  lng: number
  pricePerKwh: number
  schedule: Schedule
  connectors: StoredConnector[]
}

export interface StoredBooking {
  id: number
  userId: number
  stationId: number
  connectorId: number
  start: string
  end: string
  status: BookingStatus
  expiresAt: string | null
  pricePerKwh: number
}

export interface StoredSession {
  id: number
  userId: number
  bookingId: number | null
  stationId: number
  connectorId: number
  startedAt: string
  active: boolean
  startPercent: number
  batteryKwh: number
  pricePerKwh: number
  // Підсумок; записуємо, коли зарядку завершено
  percent: number
  energyKwh: number
  minutes: number
  cost: number
}

export interface StoredIncident {
  id: number
  stationId: number
  connectorId: number
  code: IncidentCode
  openedAt: string
  resolvedAt: string | null
}

export interface StoredPayout extends Payout {
  ownerId: number
}

export interface Database {
  version: number
  nextId: number
  users: StoredUser[]
  stations: StoredStation[]
  bookings: StoredBooking[]
  sessions: StoredSession[]
  incidents: StoredIncident[]
  payouts: StoredPayout[]
}

const DB_KEY = 'evshare-db'
const USER_KEY = 'evshare-user'
const VERSION = 2 // збільште, якщо змінили форму або початкові дані: стара база створиться заново

// Запасне сховище на випадок, коли браузер забороняє localStorage
const memory = new Map<string, string>()

function readKey(key: string) {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

function writeKey(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    memory.delete(key)
  } catch {
    if (value === null) memory.delete(key)
    else memory.set(key, value)
  }
}

function readDatabase(): Database {
  try {
    const db = JSON.parse(readKey(DB_KEY) ?? 'null') as Database | null
    if (db?.version === VERSION) return db
  } catch {
    // Зіпсовані дані: створимо нові
  }
  return createSeed(VERSION)
}

// Імітує один запит до сервера: коротка пауза, робота з базою, збереження.
// Якщо work кидає помилку, зміни не зберігаються
export async function request<T>(work: (db: Database, now: number) => T): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 120))
  const db = readDatabase()
  const now = Date.now()
  settle(db, now)
  const result = work(db, now)
  const text = JSON.stringify(db)
  if (text !== readKey(DB_KEY)) writeKey(DB_KEY, text)
  return result
}

// Хто зараз увійшов. На етапі 3 тут буде токен від сервера
export const setCurrentUserId = (id: number | null) =>
  writeKey(USER_KEY, id === null ? null : String(id))

export function findCurrentUser(db: Database) {
  const id = Number(readKey(USER_KEY))
  return db.users.find((user) => user.id === id) ?? null
}

// Повертає користувача або помилку, якщо він не увійшов чи має іншу роль
export function requireUser(db: Database, role?: Role) {
  const user = findCurrentUser(db)
  if (!user) throw new ApiError('unauthorized')
  if (role && user.role !== role) throw new ApiError('forbidden')
  return user
}

export function clearStorage() {
  writeKey(DB_KEY, null)
  writeKey(USER_KEY, null)
}
