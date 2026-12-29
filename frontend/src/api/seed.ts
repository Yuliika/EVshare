// Початкові тестові дані: створюються під час першого відкриття сайту
import { hash, round2, SERVICE_FEE, toIso } from './logic'
import type { Database, StoredSession, StoredStation } from './storage'

const DAY = 24 * 60 * 60_000
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const DEMO_PASSWORD = 'demo1234'

// Львів, по одній станції в кожному районі. Назви й адреси вигадані
const stations: StoredStation[] = [
  {
    id: 1,
    ownerId: 2,
    name: { uk: 'Левова брама', en: 'Lion Gate' },
    address: {
      uk: 'Галицький район, вул. Ліхтарників, 7',
      en: 'Halytskyi District, 7 Likhtarnykiv St',
    },
    lat: 49.8415,
    lng: 24.031,
    pricePerKwh: 16,
    schedule: { days: EVERY_DAY, open: '00:00', close: '24:00' },
    connectors: [
      { id: 1, type: 'CCS2', powerKw: 120 },
      { id: 2, type: 'CCS2', powerKw: 120 },
      { id: 3, type: 'Type 2', powerKw: 22 },
    ],
  },
  {
    id: 2,
    ownerId: 4,
    name: { uk: 'Тиха іскра', en: 'Quiet Spark' },
    address: {
      uk: 'Франківський район, вул. Кавових Зерен, 24',
      en: 'Frankivskyi District, 24 Kavovykh Zeren St',
    },
    lat: 49.823,
    lng: 24,
    pricePerKwh: 18.5,
    schedule: { days: EVERY_DAY, open: '00:00', close: '24:00' },
    connectors: [
      { id: 4, type: 'CCS2', powerKw: 150 },
      { id: 5, type: 'CHAdeMO', powerKw: 50 },
    ],
  },
  {
    id: 3,
    ownerId: 2,
    name: { uk: 'Зелений вольт', en: 'Green Volt' },
    address: {
      uk: 'Сихівський район, вул. Соснової Шишки, 15',
      en: 'Sykhivskyi District, 15 Sosnovoi Shyshky St',
    },
    lat: 49.795,
    lng: 24.056,
    pricePerKwh: 14,
    schedule: { days: EVERY_DAY, open: '07:00', close: '23:00' },
    connectors: [
      { id: 6, type: 'Type 2', powerKw: 22 },
      { id: 7, type: 'Type 2', powerKw: 22 },
      { id: 8, type: 'CCS2', powerKw: 60 },
    ],
  },
  {
    id: 4,
    ownerId: 2,
    name: { uk: 'Північний заряд', en: 'North Charge' },
    address: {
      uk: 'Шевченківський район, вул. Вітряних Млинів, 48',
      en: 'Shevchenkivskyi District, 48 Vitrianykh Mlyniv St',
    },
    lat: 49.865,
    lng: 24.02,
    pricePerKwh: 15.5,
    schedule: { days: EVERY_DAY, open: '00:00', close: '24:00' },
    connectors: [
      { id: 9, type: 'CCS2', powerKw: 90 },
      { id: 10, type: 'CCS2', powerKw: 90 },
      { id: 11, type: 'CHAdeMO', powerKw: 50 },
    ],
  },
  {
    id: 5,
    ownerId: 4,
    name: { uk: 'Перон', en: 'Platform' },
    address: {
      uk: 'Залізничний район, вул. Семафорна Петля, 3',
      en: 'Zaliznychnyi District, 3 Semaforna Petlia St',
    },
    lat: 49.837,
    lng: 23.975,
    pricePerKwh: 15,
    schedule: { days: [1, 2, 3, 4, 5, 6], open: '08:00', close: '20:00' },
    connectors: [{ id: 12, type: 'CCS2', powerKw: 60 }],
  },
  {
    id: 6,
    ownerId: 4,
    name: { uk: 'Старий ліхтар', en: 'Old Lantern' },
    address: {
      uk: 'Личаківський район, вул. Кам’яного Саду, 31',
      en: 'Lychakivskyi District, 31 Kamianoho Sadu St',
    },
    lat: 49.838,
    lng: 24.068,
    pricePerKwh: 17,
    schedule: { days: EVERY_DAY, open: '06:00', close: '24:00' },
    connectors: [
      { id: 13, type: 'CCS2', powerKw: 100 },
      { id: 14, type: 'Type 2', powerKw: 22 },
    ],
  },
]

export function createSeed(version: number): Database {
  const now = Date.now()
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  // Момент «стільки-то днів тому о такій-то годині»
  const at = (daysAgo: number, hour: number, minute = 0) =>
    new Date(midnight - daysAgo * DAY).setHours(hour, minute)

  const db: Database = {
    version,
    nextId: 1000,
    stations: structuredClone(stations),
    users: [
      { id: 1, name: 'Олена Водій', email: 'driver@evshare.test', phone: '', role: 'driver', batteryKwh: 60, password: DEMO_PASSWORD },
      { id: 2, name: 'Андрій Власник', email: 'owner@evshare.test', phone: '', role: 'owner', batteryKwh: 60, password: DEMO_PASSWORD },
      { id: 3, name: 'Ірина Адмін', email: 'admin@evshare.test', phone: '', role: 'admin', batteryKwh: 60, password: DEMO_PASSWORD },
      { id: 4, name: 'Марко Власник', email: 'owner2@evshare.test', phone: '', role: 'owner', batteryKwh: 60, password: DEMO_PASSWORD },
      { id: 5, name: 'Тарас Водій', email: 'driver2@evshare.test', phone: '', role: 'driver', batteryKwh: 50, password: DEMO_PASSWORD },
    ],
    incidents: [
      { id: 101, stationId: 3, connectorId: 8, code: 'offline', openedAt: toIso(at(1, 18, 20)), resolvedAt: null },
      { id: 102, stationId: 5, connectorId: 12, code: 'overheat', openedAt: toIso(at(3, 14, 5)), resolvedAt: null },
      { id: 103, stationId: 1, connectorId: 2, code: 'cable', openedAt: toIso(at(8, 9, 40)), resolvedAt: toIso(at(7, 12, 0)) },
      { id: 104, stationId: 4, connectorId: 11, code: 'offline', openedAt: toIso(at(11, 21, 15)), resolvedAt: toIso(at(11, 22, 30)) },
    ],
    bookings: [],
    sessions: [],
    payouts: [],
  }

  // Завершена зарядка в минулому
  function addSession(
    userId: number,
    station: StoredStation,
    connectorIndex: number,
    startedAt: number,
    energyKwh: number,
  ): StoredSession {
    const connector = station.connectors[connectorIndex]
    const session: StoredSession = {
      id: 200 + db.sessions.length,
      userId,
      bookingId: null,
      stationId: station.id,
      connectorId: connector.id,
      startedAt: toIso(startedAt),
      active: false,
      startPercent: 20,
      batteryKwh: 60,
      pricePerKwh: station.pricePerKwh,
      percent: 20 + (energyKwh / 60) * 100,
      energyKwh,
      minutes: Math.ceil((energyKwh / Math.min(connector.powerKw, 90)) * 60),
      cost: round2(energyKwh * station.pricePerKwh),
    }
    db.sessions.push(session)
    return session
  }

  // Зарядки інших водіїв за два тижні: з них складаються графіки й виплати
  for (let day = 14; day >= 1; day--) {
    for (const station of db.stations) {
      const count = 1 + (hash(station.id, day) % 3)
      for (let i = 0; i < count; i++) {
        const seed = day * 10 + i
        const index = hash(station.id + 50, seed) % station.connectors.length
        const startedAt = at(day, 8 + i * 4, hash(station.id, seed) % 60)
        const broken = db.incidents.some(
          (item) =>
            item.connectorId === station.connectors[index].id &&
            startedAt >= Date.parse(item.openedAt) &&
            startedAt < Date.parse(item.resolvedAt ?? toIso(now)),
        )
        if (!broken) addSession(5, station, index, startedAt, 10 + hash(seed, station.id) * 0.35)
      }
    }
  }

  // Історія тестового водія: три зарядки й одна неявка
  const history = [
    { id: 301, daysAgo: 9, hour: 18, station: 0, connector: 0, energy: 31.4 },
    { id: 302, daysAgo: 5, hour: 12, station: 3, connector: 1, energy: 24.85 },
    { id: 303, daysAgo: 4, hour: 9, station: 1, connector: 1, energy: 0 },
    { id: 304, daysAgo: 2, hour: 19, station: 2, connector: 0, energy: 12.6 },
  ]
  for (const item of history) {
    const station = db.stations[item.station]
    const start = at(item.daysAgo, item.hour)
    db.bookings.push({
      id: item.id,
      userId: 1,
      stationId: station.id,
      connectorId: station.connectors[item.connector].id,
      start: toIso(start),
      end: toIso(start + 30 * 60_000),
      status: item.energy ? 'completed' : 'noShow',
      expiresAt: null,
      pricePerKwh: station.pricePerKwh,
    })
    if (item.energy) {
      addSession(1, station, item.connector, start + 2 * 60_000, item.energy).bookingId = item.id
    }
  }

  // Власники вже отримали частину грошей
  for (const ownerId of [2, 4]) {
    const own = db.stations.filter((s) => s.ownerId === ownerId).map((s) => s.id)
    const revenue = db.sessions
      .filter((s) => own.includes(s.stationId))
      .reduce((sum, s) => sum + s.cost, 0)
    db.payouts.push({
      id: 400 + ownerId,
      ownerId,
      amount: round2(revenue * (1 - SERVICE_FEE) * 0.6),
      createdAt: toIso(at(3, 10)),
      status: 'paid',
    })
  }
  return db
}
