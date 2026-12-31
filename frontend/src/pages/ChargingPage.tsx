import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { api, type Booking, type ErrorCode, type Session, type SessionStage } from '../api'
import { AccessInfo } from '../components/AccessInfo'
import { Battery } from '../components/Battery'
import { DataState, ErrorText } from '../components/DataState'
import { PayButton } from '../components/PayButton'
import { ReceiptRows } from '../components/Receipt'
import { StatusBadge, type Tone } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { errorCode, useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useNow } from '../utils/useNow'
import { NotFoundPage } from './NotFoundPage'

// Зарядка за бронюванням: почати → стежити → батарея повна → забрати авто → чек
export function ChargingPage() {
  const { t, local } = useSettings()
  const id = Number(useParams().bookingId)
  const { data: booking, error, reload } = useApi(() => api.getBooking(id), [id])

  if (error === 'notFound') return <NotFoundPage />
  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.charging}`}</title>
      <h1>{t.pages.charging}</h1>
      {!booking ? (
        <DataState loading error={error} onRetry={reload} />
      ) : (
        <>
          <p className="mt-3 max-w-2xl text-lg text-muted">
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
      <section className="card mt-8 max-w-176 space-y-6 p-panel">
        <p>{t.charging.pending}</p>
        <Link to={`/stations/${booking.station.id}/booking?booking=${booking.id}`} className="button">
          {t.charging.toConfirm}
        </Link>
      </section>
    )
  }
  if (booking.status === 'requested') {
    return (
      <section className="card mt-8 max-w-176 space-y-6 p-panel">
        <p>{t.booking.requestedText}</p>
        <Link to="/bookings" className="button button--outline">
          {t.booking.toBookings}
        </Link>
      </section>
    )
  }
  if (booking.status !== 'confirmed' || now >= Date.parse(booking.end)) {
    return (
      <section className="card mt-8 max-w-176 space-y-6 p-panel">
        <p>{t.charging.noShow}</p>
        <Link to="/map" className="button">
          {t.charging.findStation}
        </Link>
      </section>
    )
  }

  const early = now < Date.parse(booking.canStartFrom)
  return (
    <section className="card mt-8 max-w-176 space-y-6 p-panel">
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

const STAGE_TONE: Record<SessionStage, Tone> = {
  charging: 'ok',
  grace: 'warn',
  idle: 'danger',
  done: 'muted',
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

  const { active, stage } = session
  return (
    <section className="card mt-8 max-w-176 space-y-6 p-panel">
      <div role="status">
        <StatusBadge tone={STAGE_TONE[stage]}>{t.charging.stage[stage]}</StatusBadge>
      </div>
      <Battery percent={session.percent} charging={stage === 'charging'} />

      {active ? (
        <>
          {stage !== 'charging' && <IdleTimer session={session} />}
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-5 [&_dd]:text-3xl [&_dd]:font-bold [&_dd]:tabular-nums [&_dt]:text-muted">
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
            className={`button ${stage === 'charging' ? 'button--danger' : ''}`}
            disabled={busy}
            onClick={() => run(async () => setSession(await api.stopSession(session.id)))}
          >
            {stage === 'charging' ? t.charging.stop : t.charging.pickUp}
          </button>
          <p className="text-muted">{t.charging.demoNote}</p>
        </>
      ) : (
        <>
          <ReceiptRows session={session} />
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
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

// Батарея повна, а авто ще на місці: спершу безкоштовні хвилини, потім плата, що зростає
function IdleTimer({ session }: { session: Session }) {
  const { t } = useSettings()
  const format = useFormat()
  const paying = session.stage === 'idle'
  const freeLeft = Math.max(0, session.graceMinutes - session.idleMinutes)

  return (
    <div className={`rounded-xl border border-s-5 px-5 py-4 ${paying ? 'border-danger' : 'border-warn'}`}>
      <p>{paying ? t.charging.idleCost : t.charging.freeLeft}</p>
      <p
        className={`text-[clamp(2.2rem,9vw,3.25rem)] leading-[1.2] font-bold tabular-nums ${paying ? 'text-danger-text' : 'text-warn-text'}`}
        role="timer"
      >
        {paying ? format.money(session.idleCost) : `${freeLeft} ${t.common.min}`}
      </p>
      <p>
        {t.charging.standing}: {session.idleMinutes} {t.common.min}.{' '}
        {paying ? t.charging.rate : t.charging.thenRate}: {format.money(session.idleFee)}/{t.common.min}
      </p>
      <p className="text-muted">{t.charging.pickUpNote}</p>
    </div>
  )
}
