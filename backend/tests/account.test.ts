// Налаштування користувача: вибір, пароль, телефон, аватарка, профіль
import { readdirSync } from 'node:fs'
import request from 'supertest'
import { expect, test } from 'vitest'
import { AVATAR_MAX_BYTES, config } from '../src/config.js'
import { client, forward, guest, login, server, type Client } from './helpers.js'

const zeros = Buffer.alloc(100, '0')
const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), zeros])
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), zeros])
const WEBP = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), zeros])

// Надсилає файл так само, як сайт: самим тілом запиту
const upload = (who: Client, content: Buffer) =>
  request(server)
    .put('/api/account/avatar')
    .set('Authorization', `Bearer ${who.token}`)
    .set('Content-Type', 'image/png')
    .send(content)

test('початкові значення й часткова зміна', async () => {
  const driver = await login('driver')
  const me = await driver.get('/api/auth/me')
  expect(me.body).toMatchObject({
    language: null,
    city: 'lviv',
    routeApp: 'google',
    notifications: { push: true, sms: false, muted: [] },
  })

  await driver.put('/api/account/settings', { language: 'pl', theme: 'auto' })
  const defaultFilters = { parking: true, gated: false, guarded: true, alwaysOpen: true }
  const saved = await driver.put('/api/account/settings', { defaultFilters, connectorType: 'GB/T', maxPowerKw: 90 })
  // Друге збереження не зачепило першого
  expect(saved.body).toMatchObject({
    language: 'pl',
    theme: 'auto',
    defaultFilters,
    connectorType: 'GB/T',
    maxPowerKw: 90,
  })
  // «Не вказано» теж можна зберегти
  expect((await driver.put('/api/account/settings', { connectorType: null })).body.connectorType).toBeNull()
})

test.each([
  { language: 'xx' },
  { theme: 'night' },
  { theme: null },
  { city: 'atlantis' },
  { notifications: { muted: ['unknown'] } },
  { maxPowerKw: 0 },
])('неправильні налаштування відхиляємо: %j', async (body) => {
  expect((await (await login('driver')).put('/api/account/settings', body)).status).toBe(422)
})

test('зміна пароля вимикає старі токени', async () => {
  const old = await login('driver')
  const wrong = await old.post('/api/account/password', { current: 'не той', new: 'новий-пароль' })
  expect(wrong.body.code).toBe('wrongPassword')

  const changed = await old.post('/api/account/password', { current: 'demo1234', new: 'новий-пароль' })
  expect((await old.get('/api/auth/me')).status).toBe(401)
  expect((await client(changed.body.token).get('/api/auth/me')).status).toBe(200)
  const again = await guest.post('/api/auth/login', { email: 'driver@evshare.test', password: 'новий-пароль' })
  expect(again.status).toBe(200)
})

test('підтвердження телефону', async () => {
  const driver = await login('driver')
  const getCode = async () => (await driver.post('/api/account/phone/code')).body.code
  const verify = (code: string) => driver.post('/api/account/phone/verify', { code })
  expect(await getCode()).toBe('phoneMissing')

  const profile = { name: 'Олена', batteryKwh: 60, phone: '+380 67 123 45 67' }
  await driver.put('/api/auth/me', profile)
  let code = await getCode()
  expect((await verify(code === '000000' ? '111111' : '000000')).status).toBe(422)
  expect((await verify(code)).body.phoneVerified).toBe(true)
  // Код одноразовий, а новий номер треба підтверджувати знову
  expect((await verify(code)).status).toBe(422)
  const changed = await driver.put('/api/auth/me', { ...profile, phone: '+380501112233' })
  expect(changed.body.phoneVerified).toBe(false)

  code = await getCode()
  forward({ minutes: 10 })
  expect((await verify(code)).status).toBe(422)
})

test('профіль зберігає авто', async () => {
  const car = { carBrand: 'Škoda', carModel: 'Enyaq', maxPowerKw: 135 }
  const saved = await (await login('owner')).put('/api/auth/me', { name: 'Андрій', batteryKwh: 77, ...car })
  expect(saved.body).toMatchObject(car)
})

// ---------- Аватарка ----------

test.each([
  ['png', PNG],
  ['jpg', JPG],
  ['webp', WEBP],
])('завантаження %s', async (extension, content) => {
  const { avatarUrl } = (await upload(await login('driver'), content)).body
  expect(avatarUrl).toMatch(new RegExp(`\\.${extension}$`))
  expect((await guest.get(avatarUrl)).body).toEqual(content)
})

test('файл можна надіслати й формою (multer)', async () => {
  const driver = await login('driver')
  const send = (content: Buffer) =>
    request(server)
      .put('/api/account/avatar')
      .set('Authorization', `Bearer ${driver.token}`)
      .attach('avatar', content, 'photo.png')
  expect((await send(PNG)).body.avatarUrl).toMatch(/\.png$/)
  expect((await send(Buffer.alloc(AVATAR_MAX_BYTES + 1))).status).toBe(413)
})

test('нова аватарка замінює стару, і її можна видалити', async () => {
  const driver = await login('driver')
  const first = (await upload(driver, PNG)).body.avatarUrl
  const second = (await upload(driver, JPG)).body.avatarUrl
  expect((await guest.get(first)).status).toBe(404)
  expect((await driver.delete('/api/account/avatar')).body.avatarUrl).toBeNull()
  expect((await guest.get(second)).status).toBe(404)
})

test('погані файли відхиляємо', async () => {
  const driver = await login('driver')
  const before = readdirSync(config.UPLOAD_DIR)
  const code = async (content: Buffer) => (await upload(driver, content)).body.code
  expect(await code(Buffer.from('<svg onload=alert(1)>'))).toBe('badImage')
  expect(await code(Buffer.alloc(0))).toBe('badImage')
  expect(await code(Buffer.concat([PNG, Buffer.alloc(AVATAR_MAX_BYTES)]))).toBe('fileTooBig')
  expect((await upload(guest, PNG)).status).toBe(401)
  expect(readdirSync(config.UPLOAD_DIR)).toEqual(before)
})

test('рівно 2 МБ — ще можна', async () => {
  const content = Buffer.concat([PNG, Buffer.alloc(AVATAR_MAX_BYTES - PNG.length)])
  expect((await upload(await login('driver'), content)).status).toBe(200)
})
