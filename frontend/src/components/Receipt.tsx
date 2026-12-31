import { useEffect, useRef } from 'react'
import type { Session } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'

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
  if (session.idleMinutes > 0) {
    // «25 хв, з них безкоштовно 10 хв, 30,00 ₴»
    const free = Math.min(session.idleMinutes, session.graceMinutes)
    rows.push([
      t.receipt.idle,
      [
        `${session.idleMinutes} ${t.common.min}`,
        free > 0 && `${t.receipt.idleFree} ${free} ${t.common.min}`,
        format.money(session.idleCost),
      ]
        .filter(Boolean)
        .join(', '),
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
    <dl className="my-5">
      {rows.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4 border-t border-line py-2">
          <dt className="text-muted print:text-print-muted">{name}</dt>
          <dd className="text-end">{value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-line py-2 text-xl font-bold">
        <dt className="text-muted print:text-print-muted">{t.receipt.total}</dt>
        <dd className="text-end">{format.money(session.cost)}</dd>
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
      className="receipt m-auto w-[min(100%-2rem,26rem)] rounded-card border border-line bg-card p-6 text-ink backdrop:bg-shade print:visible print:absolute print:inset-[0_auto_auto_0] print:border-0 print:bg-print-page print:text-print"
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
      <p className="text-muted">{t.receipt.note}</p>
      <div className="mt-5 flex gap-3 print:hidden">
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
