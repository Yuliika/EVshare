// Вхід, реєстрація, профіль
import { Router } from 'express'
import { clock } from '../clock.js'
import { config } from '../config.js'
import { insert, isDuplicate, one, transaction, update, type Values } from '../db.js'
import { AppError } from '../errors.js'
import { findUser, type User } from '../models.js'
import { log } from '../rules.js'
import { loginBody, parse, profileBody, registerBody } from '../schemas.js'
import { auth, checkPassword, createToken, currentUser, hashPassword } from '../security.js'
import { userView } from '../views.js'

export const authRoutes = Router()

export const tokenView = (user: User) => ({ token: createToken(user), user: userView(user) })

authRoutes.post('/login', async (req, res) => {
  const data = parse(loginBody, req.body)
  const user = await one<User>(null, 'SELECT * FROM users WHERE email = @email', { email: data.email })
  // Однакова відповідь в обох випадках: не підказуємо, чи існує така пошта
  if (!user || !(await checkPassword(data.password, user.password_hash))) {
    throw new AppError(401, 'badCredentials', 'Неправильна пошта або пароль')
  }
  res.json(tokenView(user))
})

authRoutes.post('/register', async (req, res) => {
  const data = parse(registerBody, req.body)
  if (data.role === 'admin' && !config.ALLOW_ADMIN_REGISTRATION) {
    throw new AppError(403, 'adminClosed', 'Реєстрацію адміністраторів вимкнено')
  }
  const password_hash = await hashPassword(data.password)
  const user = await transaction(async (tx) => {
    const id = await insert(tx, 'users', {
      name: data.name,
      email: data.email,
      password_hash,
      role: data.role,
      created_at: clock.now(),
    })
    await log(tx, 'user_registered', { user_id: id })
    return (await findUser(tx, id))!
  }).catch((error) => {
    // База сама стежить, щоб пошта не повторювалася
    if (isDuplicate(error)) throw new AppError(409, 'emailTaken', 'Ця пошта вже зареєстрована')
    throw error
  })
  res.status(201).json(tokenView(user))
})

authRoutes.get('/me', auth(), (_req, res) => {
  res.json(userView(currentUser(res)))
})

authRoutes.put('/me', auth(), async (req, res) => {
  const user = currentUser(res)
  const data = parse(profileBody, req.body)
  const changes: Values = { name: data.name, battery_kwh: data.batteryKwh }
  if (data.phone !== undefined) {
    changes.phone = data.phone
    if (data.phone !== user.phone) {
      changes.phone_verified = false // новий номер треба підтвердити знову
      changes.phone_code = null
    }
  }
  if (data.carBrand !== undefined) changes.car_brand = data.carBrand
  if (data.carModel !== undefined) changes.car_model = data.carModel
  if (data.connectorType !== undefined) changes.connector_type = data.connectorType
  if (data.maxPowerKw !== undefined) changes.max_power_kw = data.maxPowerKw
  await update(null, 'users', user.id, changes)
  res.json(userView((await findUser(null, user.id))!))
})
