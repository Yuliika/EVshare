// Опис усіх даних сайту. Сервер повертає JSON саме такої форми (див. backend/src/views.ts).
// Дати всюди — рядки ISO, наприклад "2027-01-15T10:30:00.000Z"

import type { Language } from '../i18n'
import type { Theme } from '../settings/SettingsContext'

export type Role = 'driver' | 'owner' | 'admin'
export const ROLES: Role[] = ['driver', 'owner', 'admin']

// Про що повідомляємо. Тексти до кодів лежать у словниках, розділ notifications.codes
export const DRIVER_EVENTS = [
  'bookingConfirmed',
  'requestApproved',
  'requestRejected',
  'chargingStarted',
  'tenMinutes',
  'charge80',
  'charge100',
  'freeSpot',
  'idleStarted',
  'spotReleased',
  'interrupted',
  'queueTurn',
] as const
export const OWNER_EVENTS = [
  'newRequest',
  'carConnected',
  'chargingFinished',
  'fundsCredited',
] as const
export type NotificationCode = (typeof DRIVER_EVENTS | typeof OWNER_EVENTS)[number]

export interface NotificationSettings {
  push: boolean
  sms: boolean
  muted: NotificationCode[] // про що не повідомляти
}

export interface Notification {
  id: number
  code: NotificationCode
  text: string // готовий текст українською
  read: boolean
  channels: ('push' | 'sms')[]
  station: LocalText | null
  bookingId: number | null
  amount: number | null
  createdAt: string
}

// Зручності станції; такі самі прапорці має фільтр на карті
export const AMENITIES = ['parking', 'gated', 'guarded', 'alwaysOpen'] as const
export type Amenity = (typeof AMENITIES)[number]
export type StationFilters = Record<Amenity, boolean>

// Картка без повного номера: його не питаємо й не зберігаємо
export const CARD_BRANDS = ['Visa', 'Mastercard'] as const
export interface Card {
  id: number
  brand: (typeof CARD_BRANDS)[number]
  last4: string
}

export interface PaymentSettings {
  autoPay: boolean
  source: string // 'balance' або номер картки зі списку
  cards: Card[]
}

export type RouteApp = 'google' | 'waze' | 'apple'
export type City =
  | 'lviv'
  | 'kyiv'
  | 'ivanoFrankivsk'
  | 'ternopil'
  | 'uzhhorod'
  | 'odesa'
  | 'kharkiv'
  | 'dnipro'

export interface User {
  id: number
  name: string
  email: string
  phone: string
  phoneVerified: boolean
  role: Role
  avatarUrl: string | null
  // Авто
  carBrand: string
  carModel: string
  connectorType: ConnectorType | null
  batteryKwh: number
  maxPowerKw: number | null // скільки щонайбільше приймає авто
  // Налаштування. null — ще не вибирали
  language: Language | null
  theme: Theme | null
  routeApp: RouteApp
  city: City
  notifications: NotificationSettings
  defaultFilters: StationFilters
  balance: number
  payment: PaymentSettings
}

export type ProfileInput = Pick<User, 'name' | 'phone' | 'batteryKwh'> &
  Partial<Pick<User, 'carBrand' | 'carModel' | 'connectorType' | 'maxPowerKw'>>

export type SettingsInput = Partial<
  Pick<
    User,
    | 'language'
    | 'theme'
    | 'routeApp'
    | 'city'
    | 'notifications'
    | 'defaultFilters'
    | 'connectorType'
    | 'maxPowerKw'
  >
>

// Текст двома мовами
export interface LocalText {
  uk: string
  en: string
}

export const CONNECTOR_TYPES = ['Type 1', 'Type 2', 'CCS2', 'CHAdeMO', 'GB/T'] as const
export type ConnectorType = (typeof CONNECTOR_TYPES)[number]

// occupied — батарея повна, а авто ще стоїть
export type ConnectorStatus = 'free' | 'charging' | 'occupied' | 'reserved' | 'fault' | 'closed'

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

// Години одного дня тижня
export interface DayHours {
  day: number
  open: string
  close: string
}

export type BookingMode = 'instant' | 'manual'

export type PropertyType = 'residential' | 'business'
export type AccessMode = 'public' | 'members' // members — лише мешканці чи працівники

// Коротко про об'єкт: житловий комплекс або бізнес-центр
export interface PropertyBrief {
  id: number
  name: LocalText
  type: PropertyType
  accessMode: AccessMode
}

export interface Property extends PropertyBrief {
  ownerId: number
  address: LocalText
  description: LocalText
  city: City
  lat: number
  lng: number
  hasGateCode: boolean
  canBook: boolean | null // null — гість або не водій
  stations: Station[]
}

// Скільки портів об'єкта вільно в певний проміжок
export interface PropertySlot {
  start: string
  end: string
  freePorts: number
}

// Станція — одне паркомісце об'єкта з портом (інколи з кількома)
export interface Station {
  id: number
  ownerId: number
  property: PropertyBrief
  spotNumber: string
  chargingOnly: boolean // місце лише для зарядки
  name: LocalText
  address: LocalText
  city: City
  lat: number // широта
  lng: number // довгота
  pricePerKwh: number
  sessionFee: number // фіксована плата за зарядку
  idleFee: number // плата за хвилину простою
  graceMinutes: number // перші хвилини простою безкоштовні
  hours: DayHours[] // лише робочі дні
  amenities: StationFilters
  bookingMode: BookingMode // manual — бронювання підтверджує власник
  connectors: Connector[]
}

// Числа для лічильників на головній
export interface PublicStats {
  stations: number
  cities: number
  sessions: number
}

// Нове паркомісце
export interface SpotInput {
  propertyId: number
  spotNumber?: string // без номера сервер візьме наступний
  chargingOnly: boolean
  pricePerKwh: number
  sessionFee: number
  idleFee: number
  graceMinutes: number
  schedule: Schedule
  connectors: { type: ConnectorType; powerKw: number }[]
}

// Проміжок у календарі станції
export interface Slot {
  start: string
  end: string
  free: boolean
}

// Очікує (слот тримається 5 хвилин) → чекає на власника (не на всіх станціях) →
// підтверджено → завершено або неявка
export type BookingStatus = 'pending' | 'requested' | 'confirmed' | 'completed' | 'noShow'

// Коротко про станцію й конектор — щоб показати бронювання без додаткових запитів
export interface Place {
  station: {
    id: number
    property: PropertyBrief
    spotNumber: string
    name: LocalText // «ЖК «Левова брама», місце 3»
    address: LocalText
    lat: number
    lng: number
  }
  connector: { id: number; type: ConnectorType; powerKw: number }
}

export interface Booking extends Place {
  id: number
  start: string
  end: string
  status: BookingStatus
  expiresAt: string | null // до якого часу тримаємо непідтверджений слот
  canStartFrom: string // з якого часу можна почати зарядку
  pricePerKwh: number // ціни, зафіксовані під час бронювання
  sessionFee: number
  idleFee: number
  graceMinutes: number
  sessionId: number | null
  access: { instructions: string; gateCode: string } | null // лише для підтвердженого
}

export type SessionStage = 'charging' | 'grace' | 'idle' | 'done'

// Одна зарядка
export interface Session extends Place {
  id: number
  bookingId: number | null
  startedAt: string
  active: boolean
  // заряджається → стоїть безкоштовно → іде плата за простій → авто забрали
  stage: SessionStage
  percent: number // заряд батареї зараз
  powerKw: number // поточна потужність
  energyKwh: number
  minutes: number
  pricePerKwh: number
  sessionFee: number
  idleFee: number
  graceMinutes: number
  idleMinutes: number // скільки авто стоїть із повною батареєю
  idleCost: number
  cost: number
  paid: boolean
  paymentMethod: string | null // 'balance' або, наприклад, 'Visa 4242'
}

export type IncidentCode = 'overheat' | 'offline' | 'cable'

export interface Incident extends Place {
  id: number
  code: IncidentCode
  openedAt: string
  resolvedAt: string | null
}

// Усе, що власник налаштовує для своєї станції
export interface StationSettings {
  pricePerKwh: number
  sessionFee: number
  idleFee: number
  graceMinutes: number
  spotNumber: string
  chargingOnly: boolean
  hours: DayHours[]
  accessInstructions: string
  gateCode: string
  bookingMode: BookingMode
  powerLimitKw: number | null
  hasParking: boolean
  isGated: boolean
  isGuarded: boolean
}

interface StationTotals extends Station {
  sessionCount: number
  revenue: number
}

export interface OwnerStation extends StationTotals {
  settings: StationSettings
}

// ---------- Кабінет власника: об'єкти ----------

export interface PropertyRules {
  name: string
  type: PropertyType
  address: string
  description: string
  accessMode: AccessMode
  accessInstructions: string
  gateCode: string
}
export interface PropertyInput extends PropertyRules {
  city: City
  lat: number
  lng: number
}

export type PropertyTariff = Pick<Station, 'pricePerKwh' | 'sessionFee' | 'idleFee' | 'graceMinutes'>

// Авто, яке стоїть на місці просто зараз
export interface Visit {
  sessionId: number
  stationId: number
  connectorId: number
  station: LocalText
  driverName: string
  car: string
  startedAt: string
  stage: SessionStage
  idleMinutes: number
  idleCost: number
}

export interface OwnerProperty extends Property {
  accessInstructions: string
  gateCode: string
  members: { id: number; name: string; email: string }[]
  visits: Visit[]
  report: {
    sessions: number
    energyKwh: number
    revenue: number
    idleSessions: number
    idleMinutes: number
    idleRevenue: number
    recent: {
      sessionId: number
      station: LocalText
      driverName: string
      startedAt: string
      idleMinutes: number
      idleCost: number
    }[]
  }
}

// ---------- Черга ----------

export interface QueueEntry {
  id: number
  property: PropertyBrief
  start: string
  end: string
  connectorType: ConnectorType | null
  status: 'waiting' | 'offered'
  position: number
  offer: (Place & { expiresAt: string }) | null // порт, який тримаємо для водія
}

// Запит водія, на який має відповісти власник
export interface BookingRequest extends Place {
  id: number
  driverName: string
  car: string
  start: string
  end: string
  expiresAt: string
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

export interface AdminStation extends StationTotals {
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
  | 'wrongPassword'
  | 'phoneMissing'
  | 'badCode'
  | 'badImage'
  | 'fileTooBig'
  | 'tooManyCards'
  | 'notEnoughMoney'
  | 'membersOnly'
  | 'portsFree'
  | 'alreadyQueued'
  | 'stillCharging'
  | 'spotEmpty'
  | 'spotTaken'
  | 'driverNotFound'
  | 'serverDown'
  | 'unknown'

export class ApiError extends Error {
  code: ErrorCode
  constructor(code: ErrorCode) {
    super(code)
    this.code = code
  }
}
