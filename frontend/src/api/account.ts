// Налаштування користувача: вибір, телефон, аватарка, сповіщення
import { del, get, post, put } from './client'
import type { Notification, SettingsInput, User } from './types'

// Можна надіслати лише ті поля, які змінилися
export function updateSettings(input: SettingsInput): Promise<User> {
  return put('/account/settings', input)
}

// Імітація SMS: сервер повертає код просто у відповіді
export async function sendPhoneCode(): Promise<string> {
  return (await post<{ code: string }>('/account/phone/code')).code
}

export function verifyPhone(code: string): Promise<User> {
  return post('/account/phone/verify', { code })
}

export function uploadAvatar(file: File): Promise<User> {
  return put('/account/avatar', file)
}

export function deleteAvatar(): Promise<User> {
  return del('/account/avatar')
}

// Останні 10 сповіщень
export function getNotifications(): Promise<Notification[]> {
  return get('/account/notifications')
}

// Ще не показані. Сервер одразу позначає їх показаними
export function takeNewNotifications(): Promise<Notification[]> {
  return post('/account/notifications/new')
}
