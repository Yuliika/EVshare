import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, type Booking, type ErrorCode, type Session } from '../api'
import { AccessInfo } from '../components/AccessInfo'
import { Battery } from '../components/Battery'
import { DataState, ErrorText } from '../components/DataState'
import { PayButton } from '../components/PayButton'
import { ReceiptRows } from '../components/Receipt'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { errorCode, useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useNow } from '../utils/useNow'
import { NotFoundPage } from './NotFoundPage'
import styles from './ChargingPage.module.css'

// Зарядка за бронюванням: почати → стежити → зупинити → чек
export function ChargingPage() {
  const { t, local } = useSettings()
  const id = Number(useParams().bookingId)
  const { data: booking, error, reload } = useApi(() => api.getBooking(id), [id])

  if (error === 'notFound') return <NotFoundPage />
  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.charging}`}</title>
      <h1>{t.pages.charging}</h1>
      {!booking ? (
        <DataState loading error={error} onRetry={reload} />
      ) : (
        <>
          <p className="lead">
            {local(booking.station.name)}, {booking.connector.type} {booking.connector.powerKw}{' '}
            {t.station.kw}
          </p>
          {booking.sessionId ? (
            <LiveSession sessionId={booking.sessionId} />
          ) : (
            <StartPanel booking={booking} onStarted={reload} />
          )}
        </>
      )}
    </div>
  )
}

// До початку зарядки
function StartPanel({ booking, onStarted }: { booking: Booking; onStarted: () => Promise<void> }) {
  const { t } = useSettings()
  const format = useFormat()
  const now = useNow()
  const { busy, error, run } = useAction()

  if (booking.status === 'pending') {
    return (
      <section className={`card ${styles.panel}`}>
        <p>{t.charging.pending}</p>
        <Link to={`/stations/${booking.station.id}/booking?booking=${booking.id}`} className="button">
          {t.charging.toConfirm}
        </Link>
      </section>
    )
  }
  if (booking.status === 'requested') {
    return (
      <section className={`card ${styles.panel}`}>
        <p>{t.booking.requestedText}</p>
        <Link to="/bookings" className="button button--outline">
          {t.booking.toBookings}
        </Link>
      </section>
    )
  }
  if (booking.status !== 'confirmed' || now >= Date.parse(booking.end)) {
    return (
      <section className={`card ${styles.panel}`}>
        <p>{t.charging.noShow}</p>
        <Link to="/map" className="button">
          {t.charging.findStation}
        </Link>
      </section>
    )
  }

  const early = now < Date.parse(booking.canStartFrom)
  return (
    <section className={`card ${styles.panel}`}>
      <Battery percent={0} charging={false} />
      <p>
        {early
          ? `${t.charging.tooEarly} ${format.dateTime(booking.canStartFrom)}.`
          : t.charging.ready}
      </p>
      <AccessInfo booking={booking} />
      <button
        type="button"
        className="button"
        disabled={early || busy}
        onClick={() =>
          run(async () => {
            await api.startSession(booking.id)
            await onStarted()
          })
        }
      >
        {t.charging.start}
      </button>
      <ErrorText code={error} />
    </section>
  )
}

// Під час зарядки та після неї
function LiveSession({ sessionId }: { sessionId: number }) {
  const { t } = useSettings()
  const format = useFormat()
  const [session, setSession] = useState<Session | null>(null)
  const [watchError, setWatchError] = useState<ErrorCode | null>(null)
  const { busy, error, run } = useAction()

  // Підписуємося на дані; коли сторінку закривають, підписка зупиняється
  useEffect(
    () => api.watchSession(sessionId, setSession, (reason) => setWatchError(errorCode(reason))),
    [sessionId],
  )

  if (!session) {
    return <DataState loading error={watchError} onRetry={() => location.reload()} />
  }

  const { active } = session
  return (
    <section className={`card ${styles.panel}`}>
      <div role="status">
        <StatusBadge tone={active ? 'ok' : 'muted'}>
          {active ? t.charging.inProgress : t.charging.finished}
        </StatusBadge>
      </div>
      <Battery percent={session.percent} charging={active} />

      {active ? (
        <>
          {session.percent >= 100 && session.idleFee > 0 && (
            <p role="status">
              <StatusBadge tone="warn">{t.charging.full}</StatusBadge>
              <br />
              {t.charging.idleNote} {t.receipt.idle}: {session.idleMinutes} {t.common.min},{' '}
              {format.money(session.idleCost)}
            </p>
          )}
          <dl className={styles.counters}>
            <div>
              <dt>{t.common.energy}</dt>
              <dd>{format.energy(session.energyKwh)}</dd>
            </div>
            <div>
              <dt>{t.common.cost}</dt>
              <dd>{format.money(session.cost)}</dd>
            </div>
            <div>
              <dt>{t.charging.power}</dt>
              <dd>
                {format.number(session.powerKw, 1)} {t.station.kw}
              </dd>
            </div>
            <div>
              <dt>{t.common.duration}</dt>
              <dd>
                {session.minutes} {t.common.min}
              </dd>
            </div>
          </dl>
          <button
            type="button"
            className="button button--danger"
            disabled={busy}
            onClick={() => run(async () => setSession(await api.stopSession(session.id)))}
          >
            {t.charging.stop}
          </button>
          <p className="muted">{t.charging.demoNote}</p>
        </>
      ) : (
        <>
          <ReceiptRows session={session} />
          <div className="row">
            {!session.paid && (
              <PayButton session={session} onPaid={setSession} />
            )}
            <Link to="/bookings" className="button button--outline">
              {t.booking.toBookings}
            </Link>
          </div>
        </>
      )}
      <ErrorText code={error ?? watchError} />
    </section>
  )
}
