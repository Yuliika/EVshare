// Баланс і картки водія (імітація). Повного номера картки сайт не питає
import { del, post, put } from './client'
import type { Card, User } from './types'

export function addCard(card: Omit<Card, 'id'>): Promise<User> {
  return post('/payments/cards', card)
}

export function deleteCard(id: number): Promise<User> {
  return del(`/payments/cards/${id}`)
}

export function setAutoPay(autoPay: boolean, source: string): Promise<User> {
  return put('/payments/auto', { autoPay, source })
}

export function topUp(amount: number, cardId: number): Promise<User> {
  return post('/payments/topup', { amount, cardId })
}
