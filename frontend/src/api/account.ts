// Налаштування користувача: вибір, телефон, аватарка, сповіщення
import { del, get, patch, post, put } from './client'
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

// Останні 30 сповіщень і кількість непрочитаних
export function getNotifications(): Promise<{ unread: number; items: Notification[] }> {
  return get('/notifications')
}

export function readNotification(id: number): Promise<Notification> {
  return patch(`/notifications/${id}/read`)
}

export function readAllNotifications(): Promise<{ unread: number }> {
  return patch('/notifications/read-all')
}

// Ще не показані в кутку екрана. Сервер одразу позначає їх показаними
export function takeNewNotifications(): Promise<Notification[]> {
  return post('/account/notifications/new')
}
