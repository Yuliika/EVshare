// Паролі, токени входу й перевірка ролей
import { createHash } from 'node:crypto'
import bcrypt from 'bcrypt'
import type { Request, RequestHandler, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from './config.js'
import { AppError, invalidData } from './errors.js'
import { findUser, type User } from './models.js'

const BCRYPT_MAX_BYTES = 72 // довших паролів bcrypt не вміє; кирилична літера займає 2 байти

// Пароль → хеш. З хешу дізнатися пароль неможливо
export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password) > BCRYPT_MAX_BYTES) throw invalidData('Пароль задовгий')
  return bcrypt.hash(password, 12)
}

export async function checkPassword(password: string, hash: string): Promise<boolean> {
  return Buffer.byteLength(password) <= BCRYPT_MAX_BYTES && bcrypt.compare(password, hash)
}

// Відбиток поточного пароля. Після зміни пароля він інший, тож старі токени перестають діяти
const passwordMark = (user: User) =>
  createHash('sha256').update(user.password_hash).digest('hex').slice(0, 16)

// Токен — підписане посвідчення: хто це й доки воно діє
export function createToken(user: User): string {
  return jwt.sign({ pwd: passwordMark(user) }, config.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: config.JWT_LIFETIME_MINUTES * 60,
  })
}

async function userByToken(header: string | undefined): Promise<User | undefined> {
  const token = /^Bearer (.+)$/i.exec(header ?? '')?.[1]
  if (!token) return
  let payload
  try {
    payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] })
  } catch {
    return // токен підроблено або його час минув
  }
  if (typeof payload === 'string' || !payload.exp || !/^\d{1,9}$/.test(payload.sub ?? '')) return
  const user = await findUser(null, Number(payload.sub))
  return user && payload.pwd === passwordMark(user) ? user : undefined
}

// Перевірка перед запитом. auth() пускає всіх, хто увійшов, auth('driver') — лише водіїв
export function auth(role?: User['role']): RequestHandler {
  return async (req, res, next) => {
    const user = await userByToken(req.headers.authorization)
    if (!user) throw new AppError(401, 'unauthorized', 'Потрібно увійти')
    if (role && user.role !== role) throw new AppError(403, 'forbidden', 'Немає прав')
    res.locals.user = user
    next()
  }
}

// Для сторінок, відкритих усім: водій, який увійшов, побачить більше, а гість — загальне
export const maybeUser = (req: Request) => userByToken(req.headers.authorization)

// Хто надіслав запит. Працює лише після auth()
export const currentUser = (res: Response): User => res.locals.user
