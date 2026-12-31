import { useState } from 'react'
import { Link } from 'react-router'
import { api, type BookingRequest, type OwnerStation } from '../api'
import { DataState, ErrorText } from '../components/DataState'
import { ScheduleText } from '../components/ScheduleText'
import { StationForm } from '../components/StationForm'
import { StatTiles } from '../components/StatTiles'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import styles from './OwnerPage.module.css'

// Кабінет власника: гроші, запити водіїв, станції, виплати
export default function OwnerPage() {
  const { t } = useSettings()
  const format = useFormat()
  const [adding, setAdding] = useState(false)
  const [created, setCreated] = useState(false)
  const payout = useAction()
  const { data, error, reload } = useApi(
    async () => ({
      stations: await api.getMyStations(),
      earnings: await api.getEarnings(),
      requests: await api.getRequests(),
    }),
    [],
    10_000,
  )

  if (!data) {
    return (
      <div className="container page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { stations, earnings, requests } = data
  const hasManual = stations.some((station) => station.bookingMode === 'manual')
  return (
    <div className="container page">
      <title>{`EVshare: ${t.pages.owner}`}</title>
      <h1>{t.pages.owner}</h1>
      <StatTiles
        items={[
          { label: t.owner.balance, value: format.money(earnings.balance) },
          { label: t.owner.revenue, value: format.money(earnings.revenue) },
          { label: t.owner.fee, value: format.money(earnings.fee) },
        ]}
      />

      {(hasManual || requests.length > 0) && <Requests items={requests} onAnswered={reload} />}

      <section className="section">
        <h2>{t.owner.myStations}</h2>
        {created && (
          <p role="status" style={{ marginBottom: '1rem' }}>
            <StatusBadge tone="ok">{t.owner.created}</StatusBadge>
          </p>
        )}
        <div className={styles.stations}>
          {stations.length === 0 && <p>{t.owner.noStations}</p>}
          {stations.map((station) => (
            <StationRow key={station.id} station={station} />
          ))}
        </div>
        {adding ? (
          <StationForm
            onCancel={() => setAdding(false)}
            onCreated={() => {
              setAdding(false)
              setCreated(true)
              reload()
            }}
          />
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => {
              setAdding(true)
              setCreated(false)
            }}
          >
            {t.owner.addStation}
          </button>
        )}
      </section>

      <section className="section">
        <h2>{t.owner.payouts}</h2>
        <button
          type="button"
          className="button button--outline"
          disabled={payout.busy || earnings.balance <= 0}
          onClick={() =>
            payout.run(async () => {
              await api.requestPayout()
              await reload()
            })
          }
        >
          {t.owner.withdraw} {format.money(earnings.balance)}
        </button>
        <ErrorText code={payout.error} />
        <div className={styles.payouts}>
          {earnings.payouts.length === 0 ? (
            <p className="muted">{t.owner.noPayouts}</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">{t.common.date}</th>
                  <th scope="col">{t.common.amount}</th>
                  <th scope="col">{t.common.status}</th>
                </tr>
              </thead>
              <tbody>
                {earnings.payouts.map((item) => (
                  <tr key={item.id}>
                    <td data-label={t.common.date}>{format.dateTime(item.createdAt)}</td>
                    <td data-label={t.common.amount}>{format.money(item.amount)}</td>
                    <td data-label={t.common.status}>
                      <StatusBadge tone={item.status === 'paid' ? 'ok' : 'warn'}>
                        {t.owner.payoutStatus[item.status]}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}

// Запити на станції з ручним підтвердженням
function Requests({
  items,
  onAnswered,
}: {
  items: BookingRequest[]
  onAnswered: () => Promise<void>
}) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { busy, error, run } = useAction()

  const answer = (id: number, approve: boolean) =>
    run(async () => {
      try {
        await api.answerRequest(id, approve)
      } finally {
        await onAnswered() // навіть після помилки: запит міг уже стати неактуальним
      }
    })

  return (
    <section className="section">
      <h2>{t.requests.title}</h2>
      <ErrorText code={error} />
      {items.length === 0 ? (
        <p className="muted">{t.requests.empty}</p>
      ) : (
        <div className={styles.stations}>
          {items.map((item) => (
            <article key={item.id} className={`card ${styles.station} ${styles.top}`}>
              <div>
                <h3>
                  {format.dateTime(item.start)}–{format.time(item.end)}
                </h3>
                <p>
                  {local(item.station.name)}, {item.connector.type}, {item.connector.powerKw}{' '}
                  {t.station.kw}
                </p>
                <p className="muted">
                  {t.roles.driver}: {[item.driverName, item.car].filter(Boolean).join(', ')}
                </p>
                <StatusBadge tone="warn">
                  {t.requests.answerBefore} {format.time(item.expiresAt)}
                </StatusBadge>
              </div>
              <div className="row">
                <button className="button" disabled={busy} onClick={() => answer(item.id, true)}>
                  {t.requests.approve}
                </button>
                <button
                  className="button button--danger"
                  disabled={busy}
                  onClick={() => answer(item.id, false)}
                >
                  {t.requests.reject}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

// Одна станція. Тариф, графік і доступ змінюються в налаштуваннях
function StationRow({ station }: { station: OwnerStation }) {
  const { t, local } = useSettings()
  const format = useFormat()

  return (
    <article className={`card ${styles.station}`}>
      <div className={styles.top}>
        <div>
          <h3>
            <Link to={`/stations/${station.id}`}>{local(station.name)}</Link>
          </h3>
          <p className="muted">{local(station.address)}</p>
          <p>
            <ScheduleText hours={station.hours} />
          </p>
          <StationStateBadge station={station} />
        </div>
        <div className={styles.numbers}>
          <p>
            <strong>{format.price(station.pricePerKwh)}</strong> {t.station.perKwh}
          </p>
          <p className="muted">
            {t.owner.sessionCount}: {station.sessionCount}
          </p>
          <p className="muted">
            {t.admin.revenue}: {format.money(station.revenue)}
          </p>
        </div>
      </div>

      <p className={styles.settings}>
        <Link className="link" to={`/settings?section=stations&station=${station.id}`}>{t.stationSettings.open}</Link>
      </p>
    </article>
  )
}
