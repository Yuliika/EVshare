import { useEffect, useRef } from 'react'
import type { Session } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import styles from './Receipt.module.css'

// Рядки чека. Показуємо і в окремому вікні, і після завершення зарядки
export function ReceiptRows({ session }: { session: Session }) {
  const { t, local } = useSettings()
  const format = useFormat()

  const rows: [string, string][] = [
    [t.common.station, `${local(session.station.name)}, ${local(session.station.address)}`],
    [t.common.connector, `${session.connector.type}, ${session.connector.powerKw} ${t.station.kw}`],
    [t.common.date, format.dateTime(session.startedAt)],
    [t.common.duration, `${session.minutes} ${t.common.min}`],
    [t.common.energy, format.energy(session.energyKwh)],
    [t.common.price, `${format.price(session.pricePerKwh)} ${t.station.perKwh}`],
  ]
  if (session.sessionFee > 0) rows.push([t.receipt.sessionFee, format.money(session.sessionFee)])
  if (session.idleCost > 0) {
    rows.push([
      t.receipt.idle,
      `${session.idleMinutes} ${t.common.min}, ${format.money(session.idleCost)}`,
    ])
  }
  if (!session.active) {
    const method =
      session.paymentMethod === 'balance' ? t.receipt.fromBalance : session.paymentMethod
    rows.push([
      t.receipt.payment,
      session.paid ? [t.payment.paid, method].filter(Boolean).join(', ') : t.payment.unpaid,
    ])
  }

  return (
    <dl className={styles.rows}>
      {rows.map(([name, value]) => (
        <div key={name} className={styles.row}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
      <div className={`${styles.row} ${styles.total}`}>
        <dt>{t.receipt.total}</dt>
        <dd>{format.money(session.cost)}</dd>
      </div>
    </dl>
  )
}

// Чек у вікні поверх сторінки з кнопкою друку
export function ReceiptDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const { t } = useSettings()
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="receipt-title"
      onCancel={(event) => {
        event.preventDefault() // закриває React, а не сам браузер
        onClose()
      }}
    >
      <h2 id="receipt-title">
        {t.receipt.title} №{session.id}
      </h2>
      <ReceiptRows session={session} />
      <p className="muted">{t.receipt.note}</p>
      <div className={styles.buttons}>
        <button type="button" className="button" onClick={() => print()}>
          {t.receipt.print}
        </button>
        <button type="button" className="button button--outline" onClick={onClose}>
          {t.common.close}
        </button>
      </div>
    </dialog>
  )
}
