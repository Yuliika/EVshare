import { useState } from 'react'
import { Link } from 'react-router'
import { api, type Booking, type BookingStatus, type Session } from '../api'
import { DataState, ErrorText } from '../components/DataState'
import { PayButton } from '../components/PayButton'
import { QueueList } from '../components/QueueList'
import { ReceiptDialog } from '../components/Receipt'
import { StatusBadge, type Tone } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'

export const BOOKING_TONE: Record<BookingStatus, Tone> = {
  pending: 'warn',
  requested: 'warn',
  confirmed: 'ok',
  completed: 'muted',
  noShow: 'danger',
}

// Мої бронювання, черги й історія зарядок
export function BookingsPage() {
  const { t, local } = useSettings()
  const format = useFormat()
  const { busy, error: actionError, run } = useAction()
  const [receipt, setReceipt] = useState<Session | null>(null)
  const { data, error, reload } = useApi(
    async () => ({
      bookings: await api.getMyBookings(),
      queue: await api.getMyQueue(),
      sessions: await api.getMySessions(),
    }),
    [],
    10_000,
  )

  function cancel(booking: Booking) {
    if (!confirm(t.bookings.confirmCancel)) return
    run(async () => {
      await api.cancelBooking(booking.id)
      await reload()
    })
  }

  // Що можна зробити з бронюванням, залежить від його статусу
  function actions(booking: Booking) {
    if (booking.status === 'pending') {
      return (
        <Link to={`/stations/${booking.station.id}/booking?booking=${booking.id}`} className="button">
          {t.bookings.continue}
        </Link>
      )
    }
    if (booking.status !== 'confirmed' && booking.status !== 'requested') return null
    return (
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        {booking.status === 'confirmed' && (
          <Link to={`/charging/${booking.id}`} className="button">
            {t.bookings.charge}
          </Link>
        )}
        {!booking.sessionId && (
          <button
            type="button"
            className="button button--outline"
            disabled={busy}
            onClick={() => cancel(booking)}
          >
            {t.common.cancel}
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.bookings}`}</title>
      <h1>{t.bookings.title}</h1>
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />

      {data && (
        <>
          {data.queue.length > 0 && (
            <section className="mt-section">
              <h2 className="mb-5">{t.queue.title}</h2>
              <QueueList entries={data.queue} onChange={reload} />
            </section>
          )}
          <section className="mt-section">
            <h2 className="mb-5">{t.bookings.upcoming}</h2>
            <ErrorText code={actionError} />
            {data.bookings.length === 0 ? (
              <div className="grid justify-items-start gap-4">
                <p>{t.bookings.noBookings}</p>
                <Link to="/map" className="button">
                  {t.home.findStation}
                </Link>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t.common.time}</th>
                    <th scope="col">{t.common.station}</th>
                    <th scope="col">{t.common.connector}</th>
                    <th scope="col">{t.common.status}</th>
                    <th scope="col">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bookings.map((booking) => (
                    <tr key={booking.id}>
                      <td data-label={t.common.time}>
                        {format.dateTime(booking.start)}–{format.time(booking.end)}
                      </td>
                      <td data-label={t.common.station}>
                        <Link to={`/stations/${booking.station.id}`}>
                          {local(booking.station.name)}
                        </Link>
                      </td>
                      <td data-label={t.common.connector}>
                        {booking.connector.type}, {booking.connector.powerKw} {t.station.kw}
                      </td>
                      <td data-label={t.common.status}>
                        <StatusBadge tone={BOOKING_TONE[booking.status]}>
                          {t.booking.status[booking.status]}
                        </StatusBadge>
                      </td>
                      <td>{actions(booking)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="mt-section">
            <h2 className="mb-5">{t.bookings.sessions}</h2>
            {data.sessions.length === 0 ? (
              <p>{t.bookings.noSessions}</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t.common.date}</th>
                    <th scope="col">{t.common.station}</th>
                    <th scope="col">{t.common.duration}</th>
                    <th scope="col">{t.common.energy}</th>
                    <th scope="col">{t.receipt.idle}</th>
                    <th scope="col">{t.common.cost}</th>
                    <th scope="col">{t.bookings.receipt}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sessions.map((session) => (
                    <tr key={session.id}>
                      <td data-label={t.common.date}>{format.dateTime(session.startedAt)}</td>
                      <td data-label={t.common.station}>{local(session.station.name)}</td>
                      <td data-label={t.common.duration}>
                        {session.minutes} {t.common.min}
                      </td>
                      <td data-label={t.common.energy}>{format.energy(session.energyKwh)}</td>
                      <td data-label={t.receipt.idle}>
                        {session.idleMinutes > 0 && (
                          <span>
                            {session.idleMinutes} {t.common.min}, {format.money(session.idleCost)}
                          </span>
                        )}
                      </td>
                      <td data-label={t.common.cost}>{format.money(session.cost)}</td>
                      <td>
                        {session.active ? (
                          <Link to={`/charging/${session.bookingId}`} className="button">
                            {t.bookings.active}
                          </Link>
                        ) : (
                          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                            <button
                              type="button"
                              className="button button--outline"
                              onClick={() => setReceipt(session)}
                            >
                              {t.bookings.receipt}
                            </button>
                            {!session.paid && <PayButton session={session} onPaid={reload} />}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
      {receipt && <ReceiptDialog session={receipt} onClose={() => setReceipt(null)} />}
    </div>
  )
}
