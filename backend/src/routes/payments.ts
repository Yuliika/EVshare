// Баланс і картки водія. Усе це імітація: справжніх платежів немає.
// Повного номера картки сервер не приймає й не зберігає: лише бренд і чотири останні цифри
import { Router } from 'express'
import type sql from 'mssql'
import { round2 } from '../charging.js'
import { clock } from '../clock.js'
import { insert, lock, query, transaction, update } from '../db.js'
import { AppError, notFound } from '../errors.js'
import { findUser, type User } from '../models.js'
import { autoPayBody, cardBody, idParam, parse, paymentSettings, topUpBody, type PaymentSettings } from '../schemas.js'
import { auth, currentUser } from '../security.js'
import { userView } from '../views.js'

const MAX_CARDS = 5

export const paymentRoutes = Router()
paymentRoutes.use(auth('driver'))

// Замикає водія, щоб два одночасні запити не затерли зміни один одного,
// дає змінити платіжні налаштування й зберігає їх
async function changeWallet(userId: number, change: (payment: PaymentSettings, tx: sql.Transaction) => unknown) {
  return transaction(async (tx) => {
    const user = (await lock<User>(tx, 'users', userId))!
    const payment = paymentSettings.parse(JSON.parse(user.payment))
    await change(payment, tx)
    await update(tx, 'users', userId, { payment: JSON.stringify(payment) })
    return userView((await findUser(tx, userId))!)
  })
}

paymentRoutes.post('/cards', async (req, res) => {
  const data = parse(cardBody, req.body)
  const view = await changeWallet(currentUser(res).id, (payment) => {
    if (payment.cards.length >= MAX_CARDS) throw new AppError(409, 'tooManyCards', 'Забагато карток')
    const id = Math.max(0, ...payment.cards.map((card) => card.id)) + 1
    payment.cards.push({ id, ...data })
  })
  res.status(201).json(view)
})

paymentRoutes.delete('/cards/:id', async (req, res) => {
  const { id } = parse(idParam, req.params)
  const view = await changeWallet(currentUser(res).id, (payment) => {
    payment.cards = payment.cards.filter((card) => card.id !== id)
    if (payment.source === String(id)) payment.source = 'balance'
  })
  res.json(view)
})

// Автосписання після зарядки та звідки брати гроші
paymentRoutes.put('/auto', async (req, res) => {
  const data = parse(autoPayBody, req.body)
  const view = await changeWallet(currentUser(res).id, (payment) => {
    const known = data.source === 'balance' || payment.cards.some((card) => String(card.id) === data.source)
    if (!known) throw notFound()
    payment.autoPay = data.autoPay
    payment.source = data.source
  })
  res.json(view)
})

// Поповнює баланс із картки
paymentRoutes.post('/topup', async (req, res) => {
  const data = parse(topUpBody, req.body)
  const userId = currentUser(res).id
  const view = await changeWallet(userId, async (payment, tx) => {
    if (!payment.cards.some((card) => card.id === data.cardId)) throw notFound()
    const amount = round2(data.amount)
    await query(tx, 'UPDATE users SET balance = balance + @amount WHERE id = @userId', { amount, userId })
    await insert(tx, 'financial_transactions', { user_id: userId, type: 'topup', amount, created_at: clock.now() })
  })
  res.json(view)
})
