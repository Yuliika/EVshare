import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, type OwnerStation } from '../api'
import { DataState, ErrorText } from '../components/DataState'
import { ScheduleText } from '../components/ScheduleText'
import { StationForm } from '../components/StationForm'
import { StatTiles } from '../components/StatTiles'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatusBadge } from '../components/StatusBadge'
import { TariffFields, type Tariff } from '../components/TariffFields'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import styles from './OwnerPage.module.css'

// Кабінет власника: гроші, станції, виплати
export default function OwnerPage() {
  const { t } = useSettings()
  const format = useFormat()
  const [adding, setAdding] = useState(false)
  const [created, setCreated] = useState(false)
  const payout = useAction()
  const { data, error, reload } = useApi(
    async () => ({ stations: await api.getMyStations(), earnings: await api.getEarnings() }),
    [],
    30_000,
  )

  if (!data) {
    return (
      <div className="container page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { stations, earnings } = data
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
            <StationRow key={station.id} station={station} onSaved={reload} />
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

// Одна станція зі схованою формою графіка й тарифу
function StationRow({ station, onSaved }: { station: OwnerStation; onSaved: () => Promise<void> }) {
  const { t, language } = useSettings()
  const format = useFormat()
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  const [tariff, setTariff] = useState<Tariff>({
    price: String(station.pricePerKwh),
    schedule: station.schedule,
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    run(async () => {
      await api.updateTariff(station.id, Number(tariff.price), tariff.schedule)
      await onSaved()
      setSaved(true)
    })
  }

  return (
    <article className={`card ${styles.station}`}>
      <div className={styles.top}>
        <div>
          <h3>
            <Link to={`/stations/${station.id}`}>{station.name[language]}</Link>
          </h3>
          <p className="muted">{station.address[language]}</p>
          <p>
            <ScheduleText schedule={station.schedule} />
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

      <details>
        <summary>{t.owner.editTariff}</summary>
        <form className={styles.tariff} onSubmit={submit}>
          <TariffFields
            value={tariff}
            onChange={(value) => {
              setTariff(value)
              setSaved(false)
            }}
          />
          <ErrorText code={error} />
          <div className="row">
            <button className="button" disabled={busy}>
              {t.common.save}
            </button>
            <span role="status">{saved && <StatusBadge tone="ok">{t.common.saved}</StatusBadge>}</span>
          </div>
        </form>
      </details>
    </article>
  )
}
