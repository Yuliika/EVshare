// Опис усіх даних сайту. Сервер повертає JSON саме такої форми (див. backend/app/schemas.py).
// Дати всюди — рядки ISO, наприклад "2027-01-15T10:30:00.000Z"

export type Role = 'driver' | 'owner' | 'admin'
export const ROLES: Role[] = ['driver', 'owner', 'admin']

export interface User {
  id: number
  name: string
  email: string
  phone: string
  role: Role
  batteryKwh: number // ємність батареї авто, потрібна лише водієві
}

// Текст двома мовами
export interface LocalText {
  uk: string
  en: string
}

export type ConnectorType = 'CCS2' | 'Type 2' | 'CHAdeMO'
export const CONNECTOR_TYPES: ConnectorType[] = ['CCS2', 'Type 2', 'CHAdeMO']

export type ConnectorStatus = 'free' | 'charging' | 'reserved' | 'fault' | 'closed'

export interface Connector {
  id: number // номер конектора на своїй станції
  type: ConnectorType
  powerKw: number
  status: ConnectorStatus // стан саме зараз
}

export interface Schedule {
  days: number[] // робочі дні: 0 — неділя, 1 — понеділок ... 6 — субота
  open: string // "08:00"
  close: string // "22:00"; "24:00" означає північ
}

export interface Station {
  id: number
  ownerId: number
  name: LocalText
  address: LocalText
  lat: number // широта
  lng: number // довгота
  pricePerKwh: number
  schedule: Schedule
  connectors: Connector[]
}

export interface StationInput {
  name: string
  address: string
  lat: number
  lng: number
  pricePerKwh: number
  schedule: Schedule
  connectors: { type: ConnectorType; powerKw: number }[]
}

// Проміжок у календарі станції
export interface Slot {
  start: string
  end: string
  free: boolean
}

// Очікує (слот тримається 5 хвилин) → підтверджено → завершено або неявка
export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'noShow'

// Коротко про станцію й конектор — щоб показати бронювання без додаткових запитів
export interface Place {
  station: { id: number; name: LocalText; address: LocalText }
  connector: { id: number; type: ConnectorType; powerKw: number }
}

export interface Booking extends Place {
  id: number
  start: string
  end: string
  status: BookingStatus
  expiresAt: string | null // до якого часу тримаємо непідтверджений слот
  canStartFrom: string // з якого часу можна почати зарядку
  pricePerKwh: number // ціна, зафіксована під час бронювання
  sessionId: number | null
}

// Одна зарядка
export interface Session extends Place {
  id: number
  bookingId: number | null
  startedAt: string
  active: boolean
  percent: number // заряд батареї зараз
  powerKw: number // поточна потужність
  energyKwh: number
  minutes: number
  pricePerKwh: number
  cost: number
}

export type IncidentCode = 'overheat' | 'offline' | 'cable'

export interface Incident extends Place {
  id: number
  code: IncidentCode
  openedAt: string
  resolvedAt: string | null
}

export interface OwnerStation extends Station {
  sessionCount: number
  revenue: number
}

export interface Payout {
  id: number
  amount: number
  createdAt: string
  status: 'processing' | 'paid'
}

export interface Earnings {
  revenue: number // скільки заплатили водії
  fee: number // комісія сервісу
  balance: number // скільки можна вивести
  payouts: Payout[]
}

export interface AdminStation extends OwnerStation {
  ownerName: string
}

export interface DayStat {
  date: string
  energyKwh: number
  revenue: number
  sessions: number
}

export interface AdminOverview {
  stations: AdminStation[]
  incidents: Incident[]
  days: DayStat[] // останні 14 днів
  userCount: number
}

// Коди помилок. Текст до кожного коду лежить у словниках i18n, розділ errors
export type ErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'notFound'
  | 'badCredentials'
  | 'emailTaken'
  | 'invalidData'
  | 'badSchedule'
  | 'slotTaken'
  | 'holdExpired'
  | 'tooEarly'
  | 'connectorBusy'
  | 'alreadyCharging'
  | 'nothingToPay'
  | 'bookingInactive'
  | 'timeOverlap'
  | 'adminClosed'
  | 'serverDown'
  | 'unknown'

export class ApiError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode) {
    super(code)
    this.code = code
  }
}
