// Вхід, реєстрація, профіль
import { clearStorage, findCurrentUser, request, requireUser, setCurrentUserId, type StoredUser } from './storage'
import { ApiError, type Role, type User } from './types'

export interface RegisterInput {
  name: string
  email: string
  password: string
  role: Role
}

// Пароль ніколи не віддаємо сторінкам
function withoutPassword({ password: _, ...user }: StoredUser): User {
  return user
}

const normalize = (email: string) => email.trim().toLowerCase()

export function getCurrentUser(): Promise<User | null> {
  return request((db) => {
    const user = findCurrentUser(db)
    return user && withoutPassword(user)
  })
}

export function login(email: string, password: string): Promise<User> {
  return request((db) => {
    const user = db.users.find((u) => u.email === normalize(email) && u.password === password)
    if (!user) throw new ApiError('badCredentials')
    setCurrentUserId(user.id)
    return withoutPassword(user)
  })
}

export function register(input: RegisterInput): Promise<User> {
  return request((db) => {
    const email = normalize(input.email)
    const name = input.name.trim()
    if (!name || !email || input.password.length < 8) throw new ApiError('invalidData')
    if (db.users.some((u) => u.email === email)) throw new ApiError('emailTaken')
    const user: StoredUser = {
      id: db.nextId++,
      name,
      email,
      phone: '',
      role: input.role,
      batteryKwh: 60,
      password: input.password,
    }
    db.users.push(user)
    setCurrentUserId(user.id)
    return withoutPassword(user)
  })
}

export async function logout(): Promise<void> {
  setCurrentUserId(null)
}

export function updateProfile(
  input: Pick<User, 'name' | 'phone' | 'batteryKwh'>,
): Promise<User> {
  return request((db) => {
    const user = requireUser(db)
    const name = input.name.trim()
    if (!name || !(input.batteryKwh >= 10 && input.batteryKwh <= 250)) {
      throw new ApiError('invalidData')
    }
    Object.assign(user, { name, phone: input.phone.trim(), batteryKwh: input.batteryKwh })
    return withoutPassword(user)
  })
}

// Стирає всі тестові дані; під час наступного запиту вони створяться заново
export async function resetDemoData(): Promise<void> {
  clearStorage()
}
