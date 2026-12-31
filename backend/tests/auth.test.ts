// Вхід, реєстрація та права ролей
import jwt from 'jsonwebtoken'
import { expect, test } from 'vitest'
import { config } from '../src/config.js'
import { client, guest, login, value } from './helpers.js'

const NEW_USER = { name: 'Нова', email: 'New@Example.com', password: 'пароль-123', role: 'driver' }
const register = (part = {}) => guest.post('/api/auth/register', { ...NEW_USER, ...part })

test('вхід повертає токен і користувача', async () => {
  const me = await (await login('driver')).get('/api/auth/me')
  expect(me.status).toBe(200)
  expect(me.body.role).toBe('driver')
  expect(me.text).not.toContain('password')
})

test.each([
  ['driver@evshare.test', 'wrong'],
  ['nobody@evshare.test', 'demo1234'],
])('неправильні дані для входу: %s', async (email, password) => {
  const response = await guest.post('/api/auth/login', { email, password })
  expect(response.status).toBe(401)
  expect(response.body.code).toBe('badCredentials')
})

test('реєстрація зберігає лише хеш пароля', async () => {
  expect((await register()).status).toBe(201)
  const hash = await value('SELECT password_hash AS value FROM users WHERE email = @email', { email: 'new@example.com' })
  expect(hash).toMatch(/^\$2b\$/)
  expect(hash).not.toContain(NEW_USER.password)
  // Нові дані підходять для входу, великі літери в пошті не заважають
  const again = await guest.post('/api/auth/login', { email: 'NEW@example.com', password: NEW_USER.password })
  expect(again.status).toBe(200)
})

test('пошта не може повторюватися', async () => {
  const response = await register({ email: 'driver@evshare.test' })
  expect(response.status).toBe(409)
  expect(response.body.code).toBe('emailTaken')
})

test('короткий пароль відхиляємо й не повторюємо у відповіді', async () => {
  const response = await register({ password: 'qwe12' })
  expect(response.status).toBe(422)
  expect(response.text).not.toContain('qwe12')
})

test('реєстрацію адміністраторів можна вимкнути', async () => {
  expect((await register({ role: 'admin' })).status).toBe(403)
})

test('підроблені й прострочені токени не діють', async () => {
  const expired = jwt.sign({ sub: '1' }, config.JWT_SECRET, { expiresIn: -60 })
  const forged = jwt.sign({ sub: '1' }, 'z'.repeat(40), { expiresIn: 3600 })
  for (const token of ['garbage', expired, forged, undefined]) {
    expect((await client(token).get('/api/auth/me')).status).toBe(401)
  }
})

test('зламаний JSON дає 422, а не помилку сервера', async () => {
  const response = await guest.post('/api/auth/login').set('Content-Type', 'application/json').send('{bad')
  expect(response.status).toBe(422)
  expect(response.body.code).toBe('invalidData')
})

test.each([
  ['/api/bookings/my', 'driver'],
  ['/api/sessions/my', 'driver'],
  ['/api/owner/stations', 'owner'],
  ['/api/owner/earnings', 'owner'],
  ['/api/admin/stations', 'admin'],
  ['/api/admin/incidents', 'admin'],
  ['/api/admin/stats', 'admin'],
])('%s бачить лише %s', async (path, allowed) => {
  expect((await guest.get(path)).status).toBe(401)
  for (const role of ['driver', 'owner', 'admin']) {
    const response = await (await login(role)).get(path)
    expect(response.status).toBe(role === allowed ? 200 : 403)
  }
})
