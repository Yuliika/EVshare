// Вхід, реєстрація, профіль
import { get, getToken, post, put, setToken } from './client'
import type { Role, User } from './types'

export interface RegisterInput {
  name: string
  email: string
  password: string
  role: Role
}

interface TokenResponse {
  token: string
  user: User
}

function remember({ token, user }: TokenResponse) {
  setToken(token)
  return user
}

export async function getCurrentUser(): Promise<User | null> {
  return getToken() ? get<User>('/auth/me') : null
}

export async function login(email: string, password: string): Promise<User> {
  return remember(await post<TokenResponse>('/auth/login', { email, password }))
}

export async function register(input: RegisterInput): Promise<User> {
  return remember(await post<TokenResponse>('/auth/register', input))
}

export async function logout(): Promise<void> {
  setToken(null)
}

export function updateProfile(
  input: Pick<User, 'name' | 'phone' | 'batteryKwh'>,
): Promise<User> {
  return put('/auth/me', input)
}
