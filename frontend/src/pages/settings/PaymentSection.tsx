import { useEffect, useState } from 'react'
import { api, CARD_BRANDS, type Card } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { SaveStatus } from '../../components/SaveStatus'
import { Switch } from '../../components/Switch'
import { useSettings } from '../../settings/SettingsContext'
import { useFormat } from '../../utils/useFormat'
import { useSaver } from '../../utils/useSaver'

// Водій: баланс, картки, автосписання. Усе це імітація.
// Повного номера картки навмисно не питаємо, навіть на сторінці
export function PaymentSection() {
  const { t } = useSettings()
  const format = useFormat()
  const { user, refreshUser } = useAuth()
  const topUp = useSaver()
  const cards = useSaver()
  const auto = useSaver()
  const [amount, setAmount] = useState('200')
  const [cardId, setCardId] = useState('')
  const [brand, setBrand] = useState<Card['brand']>('Visa')
  const [last4, setLast4] = useState('')

  // Баланс міг змінитися після зарядки
  useEffect(() => {
    refreshUser()
  }, [])
  if (!user) return null

  const { payment } = user
  const cardName = (card: Card) => `${card.brand} •••• ${card.last4}`
  const chosenCard = payment.cards.find((card) => String(card.id) === cardId) ?? payment.cards[0]

  return (
    <>
      <form
        className="panel"
        onChange={topUp.clear}
        onSubmit={(event) => {
          event.preventDefault()
          topUp.send(() => api.topUp(Number(amount), chosenCard.id))
        }}
      >
        <h3>{t.payment.balance}</h3>
        <p className="text-[2.2rem] font-bold tabular-nums">{format.money(user.balance)}</p>
        {chosenCard ? (
          <>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              <label className="field">
                {t.payment.amount}
                <input
                  type="number"
                  required
                  min="10"
                  max="10000"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
              </label>
              <label className="field">
                {t.payment.fromCard}
                <select value={chosenCard.id} onChange={(event) => setCardId(event.target.value)}>
                  {payment.cards.map((card) => (
                    <option key={card.id} value={card.id}>
                      {cardName(card)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              <button className="button" disabled={topUp.busy}>
                {t.payment.topUp}
              </button>
              <SaveStatus saved={topUp.saved} error={topUp.error} />
            </div>
          </>
        ) : (
          <p className="text-muted">{t.payment.needCard}</p>
        )}
      </form>

      <div className="panel">
        <h3>{t.payment.afterCharging}</h3>
        <Switch
          label={t.payment.auto}
          checked={payment.autoPay}
          disabled={auto.busy}
          onChange={(on) => auto.send(() => api.setAutoPay(on, payment.source))}
        />
        <label className="field">
          {t.payment.source}
          <select
            value={payment.source}
            disabled={auto.busy}
            onChange={(event) =>
              auto.send(() => api.setAutoPay(payment.autoPay, event.target.value))
            }
          >
            <option value="balance">{t.payment.balance}</option>
            {payment.cards.map((card) => (
              <option key={card.id} value={card.id}>
                {cardName(card)}
              </option>
            ))}
          </select>
        </label>
        <SaveStatus saved={auto.saved} error={auto.error} />
      </div>

      <form
        className="panel"
        onSubmit={(event) => {
          event.preventDefault()
          cards.send(
            () => api.addCard({ brand, last4 }),
            () => setLast4(''),
          )
        }}
      >
        <h3>{t.payment.cards}</h3>
        {payment.cards.length === 0 && <p className="text-muted">{t.payment.noCards}</p>}
        <ul>
          {payment.cards.map((card) => (
            <li key={card.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-line py-2.75 not-first:border-t">
              <bdi dir="ltr">{cardName(card)}</bdi>
              <button
                type="button"
                className="button button--outline"
                disabled={cards.busy}
                aria-label={`${t.payment.remove}: ${card.brand} ${card.last4}`}
                onClick={() => cards.send(() => api.deleteCard(card.id))}
              >
                {t.payment.remove}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <label className="field">
            {t.payment.brand}
            <select value={brand} onChange={(e) => setBrand(e.target.value as Card['brand'])}>
              {CARD_BRANDS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.payment.last4}
            <input
              required
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4}"
              maxLength={4}
              placeholder="4242"
              value={last4}
              onChange={(event) => setLast4(event.target.value)}
            />
          </label>
        </div>
        <p className="text-muted">{t.payment.safety}</p>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <button className="button button--outline" disabled={cards.busy}>
            {t.payment.addCard}
          </button>
          <SaveStatus saved={cards.saved} error={cards.error} />
        </div>
      </form>
    </>
  )
}
