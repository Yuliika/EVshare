import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, type BookingRequest, type OwnerProperty } from '../api'
import { DataState, ErrorText } from '../components/DataState'
import { PropertyForm } from '../components/PropertyForm'
import { StatTiles } from '../components/StatTiles'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { propertyPorts } from '../utils/stations'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'

// Кабінет власника: гроші, запити водіїв, об'єкти, виплати
export default function OwnerPage() {
  const { t } = useSettings()
  const format = useFormat()
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()
  const payout = useAction()
  const { data, error, reload } = useApi(
    async () => ({
      properties: await api.getMyProperties(),
      earnings: await api.getEarnings(),
      requests: await api.getRequests(),
    }),
    [],
    10_000,
  )

  if (!data) {
    return (
      <div className="content-width py-page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { properties, earnings, requests } = data
  const hasManual = properties.some((property) =>
    property.stations.some((station) => station.bookingMode === 'manual'),
  )
  const idleRevenue = properties.reduce((sum, property) => sum + property.report.idleRevenue, 0)
  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.owner}`}</title>
      <h1>{t.pages.owner}</h1>
      <StatTiles
        items={[
          { label: t.owner.balance, value: format.money(earnings.balance) },
          { label: t.owner.revenue, value: format.money(earnings.revenue) },
          { label: t.owner.idleRevenue, value: format.money(idleRevenue) },
          { label: t.owner.fee, value: format.money(earnings.fee) },
        ]}
      />

      {(hasManual || requests.length > 0) && <Requests items={requests} onAnswered={reload} />}

      <section className="mt-section">
        <h2 className="mb-5">{t.owner.properties}</h2>
        <div className="mb-5 grid gap-5">
          {properties.length === 0 && <p>{t.owner.noProperties}</p>}
          {properties.map((property) => (
            <PropertyRow key={property.id} property={property} />
          ))}
        </div>
        {adding ? (
          // Одразу відкриваємо новий об'єкт: далі туди додають місця
          <PropertyForm
            onCancel={() => setAdding(false)}
            onSaved={(property) => navigate(`/owner/properties/${property.id}`)}
          />
        ) : (
          <button
            type="button"
            className="button"
            onClick={() => setAdding(true)}
          >
            {t.owner.addProperty}
          </button>
        )}
      </section>

      <section className="mt-section">
        <h2 className="mb-5">{t.owner.payouts}</h2>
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
        <div className="mt-6">
          {earnings.payouts.length === 0 ? (
            <p className="text-muted">{t.owner.noPayouts}</p>
          ) : (
            <table className="data-table">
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
    <section className="mt-section">
      <h2 className="mb-5">{t.requests.title}</h2>
      <ErrorText code={error} />
      {items.length === 0 ? (
        <p className="text-muted">{t.requests.empty}</p>
      ) : (
        <div className="mb-5 grid gap-5">
          {items.map((item) => (
            <article key={item.id} className="card p-5 flex flex-wrap justify-between gap-x-8 gap-y-4">
              <div>
                <h3>
                  {format.dateTime(item.start)}–{format.time(item.end)}
                </h3>
                <p>
                  {local(item.station.name)}, {item.connector.type}, {item.connector.powerKw}{' '}
                  {t.station.kw}
                </p>
                <p className="text-muted">
                  {t.roles.driver}: {[item.driverName, item.car].filter(Boolean).join(', ')}
                </p>
                <StatusBadge tone="warn">
                  {t.requests.answerBefore} {format.time(item.expiresAt)}
                </StatusBadge>
              </div>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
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

// Один об'єкт коротко. Місця, тариф і правила — на його сторінці
function PropertyRow({ property }: { property: OwnerProperty }) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { report } = property
  const standing = property.visits.filter((visit) => visit.stage !== 'charging').length

  return (
    <article className="card p-5 flex flex-wrap justify-between gap-x-8 gap-y-4">
      <div>
        <h3>
          <Link to={`/owner/properties/${property.id}`}>{local(property.name)}</Link>
        </h3>
        <p className="text-muted">
          {t.property[property.type]}, {local(property.address)}
        </p>
        <p>{t.property[property.accessMode]}</p>
        {property.stations.length > 0 ? (
          <StationStateBadge station={propertyPorts(property)} />
        ) : (
          <p className="text-muted">{t.property.noSpots}</p>
        )}
        {standing > 0 && (
          <p>
            <StatusBadge tone="warn">
              {t.owner.standing}: {standing}
            </StatusBadge>
          </p>
        )}
      </div>
      <div className="text-end">
        <p>
          {t.admin.revenue}: <strong>{format.money(report.revenue)}</strong>
        </p>
        <p className="text-muted">
          {t.owner.sessionCount}: {report.sessions}
        </p>
        <p className="text-muted">
          {t.owner.idleRevenue}: {format.money(report.idleRevenue)}
        </p>
      </div>
    </article>
  )
}
