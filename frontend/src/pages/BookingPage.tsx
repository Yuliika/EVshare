import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api, type Booking, type Station } from '../api'
import { AccessInfo } from '../components/AccessInfo'
import { DataState, ErrorText } from '../components/DataState'
import { SlotPicker, type SlotChoice } from '../components/SlotPicker'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useNow } from '../utils/useNow'
import { NotFoundPage } from './NotFoundPage'
import { firstConnector } from './StationPage'
import styles from './StationPage.module.css'

// Бронювання у два кроки:
//   1. вибрати час → слот тримається 5 хвилин;
//   2. підтвердити, поки йде таймер.
// Номер бронювання пишемо в адресу (?booking=...), тому оновлення сторінки не скидає таймер
export function BookingPage() {
  const { t, local } = useSettings()
  const id = Number(useParams().stationId)
  const [query] = useSearchParams()
  const bookingId = Number(query.get('booking')) || null
  const { data: station, error, reload } = useApi(() => api.getStation(id), [id])

  if (error === 'notFound') return <NotFoundPage />
  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.booking}`}</title>
      <h1>{t.pages.booking}</h1>
      {station ? (
        <>
          <p className="lead">
            <Link to={`/stations/${id}`}>{local(station.name)}</Link>,{' '}
            {local(station.address)}
          </p>
          {bookingId ? (
            <ConfirmStep key={bookingId} bookingId={bookingId} stationId={id} />
          ) : (
            <ChooseStep station={station} />
          )}
        </>
      ) : (
        <DataState loading error={error} onRetry={reload} />
      )}
    </div>
  )
}

// Крок 1: вибір конектора й часу
function ChooseStep({ station }: { station: Station }) {
  const { t } = useSettings()
  const format = useFormat()
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const { busy, error, run } = useAction()

  // Вибір зі сторінки станції приходить в адресі
  const [choice, setChoice] = useState<SlotChoice>(() => {
    const connectorId = Number(query.get('connector'))
    const start = query.get('start')
    const known = station.connectors.some((c) => c.id === connectorId)
    return {
      connectorId: known ? connectorId : firstConnector(station),
      start: known && start && !Number.isNaN(Date.parse(start)) ? start : null,
    }
  })
  const connector = station.connectors.find((c) => c.id === choice.connectorId)!

  function hold() {
    run(async () => {
      const booking = await api.holdSlot(station.id, choice.connectorId, choice.start!)
      navigate(`/stations/${station.id}/booking?booking=${booking.id}`, { replace: true })
    })
  }

  return (
    <section className={`card section ${styles.panel}`}>
      <h2>{t.booking.chooseTime}</h2>
      <SlotPicker station={station} value={choice} onChange={setChoice} />
      <div className={styles.action}>
        <button type="button" className="button" disabled={!choice.start || busy} onClick={hold}>
          {t.booking.hold}
        </button>
        <p aria-live="polite">
          {choice.start ? (
            <>
              {t.booking.selected}: <strong>{format.dateTime(choice.start)}</strong>, {connector.type}{' '}
              {connector.powerKw} {t.station.kw}
            </>
          ) : (
            <span className="muted">{t.booking.nothingSelected}</span>
          )}
        </p>
      </div>
      <ErrorText code={error} />
    </section>
  )
}

// Крок 2: таймер і підтвердження
function ConfirmStep({ bookingId, stationId }: { bookingId: number; stationId: number }) {
  const { t } = useSettings()
  const navigate = useNavigate()
  const now = useNow()
  const { busy, error, run } = useAction()
  // Час від часу перепитуємо: власник міг відповісти на запит
  const {
    data: booking,
    error: loadError,
    reload,
  } = useApi(() => api.getBooking(bookingId), [bookingId], 5_000)

  const msLeft = booking?.expiresAt ? Date.parse(booking.expiresAt) - now : 0
  // notFound: сервер уже звільнив прострочений слот
  const expired =
    loadError === 'notFound' ||
    error === 'holdExpired' ||
    (booking?.status === 'pending' && msLeft <= 0)

  // Запит відхилено: сервер скасував бронювання, яке щойно чекало на власника
  if (loadError === 'notFound' && booking?.status === 'requested') {
    return (
      <section className={`card section stack ${styles.panel}`} role="alert">
        <h2>{t.notifications.codes.requestRejected}</h2>
        <Link to="/map" className="button">
          {t.charging.findStation}
        </Link>
      </section>
    )
  }
  if (expired) {
    return (
      <section className={`card section stack ${styles.panel}`} role="alert">
        <h2>{t.booking.expiredTitle}</h2>
        <p>{t.booking.expiredText}</p>
        <Link to={`/stations/${stationId}/booking`} className="button">
          {t.booking.chooseAgain}
        </Link>
      </section>
    )
  }
  if (!booking) return <DataState loading error={loadError} onRetry={reload} />

  if (booking.status !== 'pending') {
    return (
      <section className={`card section stack ${styles.panel}`} role="status">
        <h2>
          {booking.status === 'confirmed'
            ? t.booking.doneTitle
            : booking.status === 'requested'
              ? t.booking.requestedTitle
              : t.booking.status[booking.status]}
        </h2>
        <BookingSummary booking={booking} />
        {booking.status === 'requested' && <p>{t.booking.requestedText}</p>}
        {booking.status === 'confirmed' && (
          <>
            <AccessInfo booking={booking} />
            <p className="muted">{t.booking.doneText}</p>
          </>
        )}
        <div className="row">
          {booking.status === 'confirmed' && (
            <Link to={`/charging/${booking.id}`} className="button">
              {t.booking.toCharging}
            </Link>
          )}
          <Link to="/bookings" className="button button--outline">
            {t.booking.toBookings}
          </Link>
        </div>
      </section>
    )
  }

  const seconds = Math.min(300, Math.ceil(msLeft / 1000))
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

  return (
    <section className={`card section stack ${styles.panel}`}>
      <h2>{t.booking.confirmTitle}</h2>
      <BookingSummary booking={booking} />
      <div>
        <p>{t.booking.timeLeft}</p>
        <p className={styles.timer} role="timer">
          {clock}
        </p>
      </div>
      <ErrorText code={error} />
      <div className="row">
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api.confirmBooking(bookingId)
              await reload()
            })
          }
        >
          {t.booking.confirm}
        </button>
        <button
          type="button"
          className="button button--outline"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await api.cancelBooking(bookingId)
              navigate(`/stations/${stationId}`, { replace: true })
            })
          }
        >
          {t.booking.release}
        </button>
      </div>
    </section>
  )
}

function BookingSummary({ booking }: { booking: Booking }) {
  const { t } = useSettings()
  const format = useFormat()
  return (
    <p>
      <strong>
        {format.dateTime(booking.start)}–{format.time(booking.end)}
      </strong>
      <br />
      {booking.connector.type}, {booking.connector.powerKw} {t.station.kw},{' '}
      {format.price(booking.pricePerKwh)} {t.station.perKwh}
    </p>
  )
}
