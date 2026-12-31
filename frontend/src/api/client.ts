// Спільна частина всіх запитів до сервера: адреса, токен, помилки
import { ApiError, type ErrorCode } from './types'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'
const TOKEN_KEY = 'evshare-token'

// Токен — «посвідчення», яке сервер видав під час входу. Зберігаємо його в браузері.
// Змінна memoryToken виручає, коли браузер забороняє localStorage
let memoryToken: string | null = null

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? memoryToken
  } catch {
    return memoryToken
  }
}

export function setToken(token: string | null) {
  memoryToken = token
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Токен діятиме до закриття вкладки
  }
}

// Повна адреса файлу з сервера, наприклад аватарки
export const fileUrl = (path: string) => BASE_URL + path

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  // Файл надсилаємо як є, решту даних — у форматі JSON
  const isFile = body instanceof Blob
  if (body !== undefined && !isFile) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: isFile ? body : body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('serverDown') // сервер не запущено або немає мережі
  }
  if (response.ok) return response.json()

  // Сервер пояснює помилку полем code, наприклад {"code": "slotTaken"}
  const error: { code?: ErrorCode } = await response.json().catch(() => ({}))
  if (error.code === 'unauthorized' && token && token === getToken()) {
    // Термін дії токена минув: забуваємо його й відкриваємо сторінку вже як гість
    setToken(null)
    location.reload()
  }
  throw new ApiError(error.code ?? 'unknown')
}

export const get = <T>(path: string) => send<T>('GET', path)
export const post = <T>(path: string, body?: unknown) => send<T>('POST', path, body)
export const put = <T>(path: string, body: unknown) => send<T>('PUT', path, body)
export const patch = <T>(path: string) => send<T>('PATCH', path)
export const del = <T>(path: string) => send<T>('DELETE', path)
