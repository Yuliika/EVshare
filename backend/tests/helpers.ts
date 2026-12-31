// Спільне для всіх тестів: дані, годинник, який можна перевести, і запити до сервера
import bcrypt from 'bcrypt'
import request from 'supertest'
import { expect } from 'vitest'
import { app } from '../src/app.js'
import { clock } from '../src/clock.js'
import { insert, one, query, type Value, type Values } from '../src/db.js'

export const PASSWORD = 'demo1234'
// 4 — найменша «вага» bcrypt: справжня (12) навмисно повільна й гальмувала б тести
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4)

// ---------- Годинник ----------

const START = Date.parse('2027-03-10T10:00:00Z') // середа, 12:00 у Львові
let time = START
clock.now = () => new Date(time)

export const resetTime = () => {
  time = START
}
export function forward({ minutes = 0, seconds = 0 }) {
  time += (minutes * 60 + seconds) * 1000
}

// ---------- Дані ----------

export const data = { property: 0, station: 0, station2: 0 }

export const addUser = (name: string, role: string) =>
  insert(null, 'users', { name, email: `${name}@evshare.test`, password_hash: PASSWORD_HASH, role })

// Перед кожним тестом: два водії, власник, адміністратор і дві цілодобові станції.
// Усе одним запитом, щоб тести йшли швидше
export async function resetData() {
  const [first, second] = await query<{ id: number; property_id: number }>(
    null,
    `DELETE FROM waitlist; DELETE FROM notifications; DELETE FROM event_logs; DELETE FROM financial_transactions; DELETE FROM meter_values;
     DELETE FROM charging_sessions; DELETE FROM bookings; DELETE FROM station_schedules_tariffs;
     DELETE FROM charging_stations; DELETE FROM property_members; DELETE FROM properties; DELETE FROM users;

     INSERT INTO users (name, email, password_hash, role)
     SELECT name, name + '@evshare.test', @hash, role
     FROM (VALUES ('driver', 'driver'), ('driver2', 'driver'), ('owner', 'owner'), ('admin', 'admin')) AS u (name, role);

     INSERT INTO properties (owner_id, name_uk, name_en, type, city, address_uk, address_en, latitude, longitude)
     SELECT id, N'ЖК «Тестовий»', 'Test Residence', 'residential', 'lviv', N'вул. Тестова', 'Test St', 49.84, 24.03
     FROM users WHERE role = 'owner';

     INSERT INTO charging_stations
       (owner_id, property_id, spot_number, name_uk, name_en, address_uk, address_en, latitude, longitude, connectors)
     SELECT u.id, p.id, n, CONCAT(N'Станція ', n), CONCAT('Station ', n), N'вул. Тестова', 'Test St', 49.84, 24.03, @connectors
     FROM users AS u JOIN properties AS p ON p.owner_id = u.id
     CROSS JOIN (VALUES (1), (2)) AS numbers (n) ORDER BY n;

     INSERT INTO station_schedules_tariffs (station_id, weekday, open_time, close_time, price_per_kwh)
     SELECT s.id, d, '00:00', '00:00', 15.5
     FROM charging_stations AS s CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS days (d);

     SELECT id, property_id FROM charging_stations ORDER BY id;`,
    {
      hash: PASSWORD_HASH,
      connectors: JSON.stringify([
        { number: 1, type: 'CCS2', powerKw: 60 },
        { number: 2, type: 'Type 2', powerKw: 22 },
      ]),
    },
  )
  data.property = first.property_id
  data.station = first.id
  data.station2 = second.id
}

// Одне значення з бази, наприклад value('SELECT COUNT(*) AS value FROM bookings')
export async function value(text: string, values: Values = {}) {
  return (await one<{ value: Value }>(null, text, values))?.value
}

export const bookingStatus = (id: number) =>
  value('SELECT status AS value FROM bookings WHERE id = @id', { id })

export const breakConnector = () =>
  insert(null, 'event_logs', {
    event_type: 'incident',
    code: 'cable',
    station_id: data.station,
    connector_number: 1,
    created_at: clock.now(),
  })

// ---------- Запити ----------

// Один сервер на файл із тестами, на будь-якому вільному порту
export const server = app.listen(0)

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

// Запит від імені користувача: driver.post('/api/bookings', {...}). Без токена — гість
export function client(token?: string) {
  const send = (method: Method) => (path: string, body?: object) => {
    const call = request(server)[method](path)
    if (token) call.set('Authorization', `Bearer ${token}`)
    return body === undefined ? call : call.send(body)
  }
  return { token, get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), delete: send('delete') }
}
export type Client = ReturnType<typeof client>
export const guest = client()

export async function login(name: string): Promise<Client> {
  const response = await guest.post('/api/auth/login', { email: `${name}@evshare.test`, password: PASSWORD })
  expect(response.status, response.text).toBe(200)
  return client(response.body.token)
}

// Бронює слот. minutes — скільки хвилин від 12:00, тобто від початкового часу годинника
export function book(who: Client, minutes = 60, { station = data.station, connector = 1 } = {}) {
  return who.post('/api/bookings', {
    stationId: station,
    connectorId: connector,
    start: new Date(START + minutes * 60_000).toISOString(),
  })
}

export const confirm = (who: Client, id: number) => who.post(`/api/bookings/${id}/confirm`)

export async function bookAndConfirm(who: Client, minutes = 60) {
  const { id } = (await book(who, minutes)).body
  return (await confirm(who, id)).body
}

// Водій бронює поточний слот і починає зарядку
export async function startCharging() {
  const driver = await login('driver')
  const booking = await bookAndConfirm(driver, 0)
  const response = await driver.post('/api/sessions', { bookingId: booking.id })
  expect(response.status, response.text).toBe(201)
  return { driver, session: response.body, booking }
}

// Змінює частину налаштувань станції від імені власника
export async function changeStation(part: object) {
  const owner = await login('owner')
  const stations = (await owner.get('/api/owner/stations')).body
  const { settings } = stations.find((item: { id: number }) => item.id === data.station)
  return owner.put(`/api/owner/stations/${data.station}/settings`, { ...settings, ...part })
}

// Коди нових сповіщень користувача
export async function newCodes(who: Client): Promise<string[]> {
  const response = await who.post('/api/account/notifications/new')
  return response.body.map((item: { code: string }) => item.code)
}
