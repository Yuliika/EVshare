import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { api, type OwnerProperty, type SessionStage } from '../api'
import { DataState, ErrorText } from '../components/DataState'
import { NumberField } from '../components/NumberField'
import { PropertyForm } from '../components/PropertyForm'
import { SaveStatus } from '../components/SaveStatus'
import { SpotForm } from '../components/SpotForm'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatTiles } from '../components/StatTiles'
import { StatusBadge, type Tone } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { NotFoundPage } from './NotFoundPage'

const STAGE_TONE: Record<SessionStage, Tone> = {
  charging: 'ok',
  grace: 'warn',
  idle: 'danger',
  done: 'muted',
}

interface PartProps {
  property: OwnerProperty
  onChange: () => Promise<void>
}

// Один об'єкт очима власника: хто стоїть, місця, звіт, тариф, правила доступу, мешканці
export default function OwnerPropertyPage() {
  const { t, local } = useSettings()
  const format = useFormat()
  const id = Number(useParams().propertyId)
  const { data, error, reload } = useApi(() => api.getMyProperties(), [], 5_000)

  if (!data) {
    return (
      <div className="content-width py-page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }
  const property = data.find((item) => item.id === id)
  if (!property) return <NotFoundPage />

  const { report } = property
  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${local(property.name)}`}</title>
      <Link className="link" to="/owner">
        {t.pages.owner}
      </Link>
      <h1>{local(property.name)}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        {t.property[property.type]}, {local(property.address)}
      </p>
      <Link className="link" to={`/properties/${id}`}>
        {t.owner.publicPage}
      </Link>

      <StatTiles
        items={[
          { label: t.admin.revenue, value: format.money(report.revenue) },
          { label: t.owner.sessionCount, value: String(report.sessions) },
          { label: t.owner.idleRevenue, value: format.money(report.idleRevenue) },
          { label: t.owner.idleTotal, value: `${format.number(report.idleMinutes)} ${t.common.min}` },
        ]}
      />

      <Visits property={property} onChange={reload} />
      <Spots property={property} onChange={reload} />
      <IdleReport property={property} />
      {property.stations.length > 0 && <TariffForm property={property} onChange={reload} />}
      <section className="mt-section">
        <h2 className="mb-5">{t.owner.rules}</h2>
        <PropertyForm property={property} onSaved={reload} />
      </section>
      <Members property={property} onChange={reload} />
    </div>
  )
}

// Хто стоїть на місцях зараз. Звільнити можна лише те, де зарядка вже завершилася
function Visits({ property, onChange }: PartProps) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { busy, error, run } = useAction()

  function release(visit: OwnerProperty['visits'][number]) {
    if (!confirm(t.owner.confirmRelease)) return
    run(async () => {
      try {
        await api.releaseSpot(visit.stationId, visit.connectorId)
      } finally {
        await onChange() // навіть після помилки: водій міг уже поїхати
      }
    })
  }

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.owner.now}</h2>
      <ErrorText code={error} />
      {property.visits.length === 0 ? (
        <p className="text-muted">{t.owner.nobody}</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t.common.station}</th>
              <th scope="col">{t.roles.driver}</th>
              <th scope="col">{t.common.status}</th>
              <th scope="col">{t.receipt.idle}</th>
              <th scope="col">{t.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {property.visits.map((visit) => (
              <tr key={visit.sessionId}>
                <td data-label={t.common.station}>{local(visit.station)}</td>
                <td data-label={t.roles.driver}>
                  {[visit.driverName, visit.car].filter(Boolean).join(', ')}
                </td>
                <td data-label={t.common.status}>
                  <StatusBadge tone={STAGE_TONE[visit.stage]}>{t.owner.stage[visit.stage]}</StatusBadge>
                </td>
                <td data-label={t.receipt.idle}>
                  {visit.idleMinutes} {t.common.min}, {format.money(visit.idleCost)}
                </td>
                <td>
                  {visit.stage !== 'charging' && (
                    <button
                      type="button"
                      className="button button--danger"
                      disabled={busy}
                      onClick={() => release(visit)}
                    >
                      {t.owner.release}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Spots({ property, onChange }: PartProps) {
  const { t } = useSettings()
  const format = useFormat()
  const [adding, setAdding] = useState(false)

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.property.spots}</h2>
      {property.stations.length === 0 && <p className="mb-5">{t.property.noSpots}</p>}
      {property.stations.length > 0 && (
        <table className="data-table mb-5">
          <thead>
            <tr>
              <th scope="col">{t.property.spot}</th>
              <th scope="col">{t.common.connector}</th>
              <th scope="col">{t.common.status}</th>
              <th scope="col">{t.common.price}</th>
              <th scope="col">{t.receipt.idle}</th>
              <th scope="col">{t.common.actions}</th>
            </tr>
          </thead>
          <tbody>
            {property.stations.map((station) => (
              <tr key={station.id}>
                <td data-label={t.property.spot}>
                  <Link to={`/stations/${station.id}`}>№{station.spotNumber}</Link>
                </td>
                <td data-label={t.common.connector}>
                  {station.connectors
                    .map((item) => `${item.type}, ${item.powerKw} ${t.station.kw}`)
                    .join('; ')}
                </td>
                <td data-label={t.common.status}>
                  <StationStateBadge station={station} />
                </td>
                <td data-label={t.common.price}>
                  {format.price(station.pricePerKwh)} {t.station.perKwh}
                </td>
                <td data-label={t.receipt.idle}>
                  {format.price(station.idleFee)} ₴/{t.common.min}
                </td>
                <td>
                  <Link className="link" to={`/settings?section=stations&station=${station.id}`}>
                    {t.stationSettings.open}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {adding ? (
        <SpotForm
          property={property}
          onCancel={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            onChange()
          }}
        />
      ) : (
        <button type="button" className="button" onClick={() => setAdding(true)}>
          {t.owner.addStation}
        </button>
      )}
    </section>
  )
}

// Останні випадки, коли заряджене авто не забрали одразу
function IdleReport({ property }: { property: OwnerProperty }) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { report } = property

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.owner.idles}</h2>
      {report.recent.length === 0 ? (
        <p className="text-muted">{t.owner.noIdles}</p>
      ) : (
        <>
          <p className="mb-5">
            {t.owner.idleSessions}: {report.idleSessions} {t.station.of} {report.sessions}
          </p>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t.common.date}</th>
                <th scope="col">{t.common.station}</th>
                <th scope="col">{t.roles.driver}</th>
                <th scope="col">{t.receipt.idle}</th>
                <th scope="col">{t.common.amount}</th>
              </tr>
            </thead>
            <tbody>
              {report.recent.map((item) => (
                <tr key={item.sessionId}>
                  <td data-label={t.common.date}>{format.dateTime(item.startedAt)}</td>
                  <td data-label={t.common.station}>{local(item.station)}</td>
                  <td data-label={t.roles.driver}>{item.driverName}</td>
                  <td data-label={t.receipt.idle}>
                    {item.idleMinutes} {t.common.min}
                  </td>
                  <td data-label={t.common.amount}>{format.money(item.idleCost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

// Одна ціна й один пільговий час для всіх місць об'єкта
function TariffForm({ property, onChange }: PartProps) {
  const { t } = useSettings()
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(false)
  const first = property.stations[0]
  const [price, setPrice] = useState(String(first.pricePerKwh))
  const [sessionFee, setSessionFee] = useState(String(first.sessionFee))
  const [idleFee, setIdleFee] = useState(String(first.idleFee))
  const [grace, setGrace] = useState(String(first.graceMinutes))
  function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    run(async () => {
      await api.updatePropertyTariff(property.id, {
        pricePerKwh: Number(price),
        sessionFee: Number(sessionFee),
        idleFee: Number(idleFee),
        graceMinutes: Number(grace),
      })
      setSaved(true)
      await onChange()
    })
  }

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.owner.tariffAll}</h2>
      <form className="card grid max-w-2xl gap-5 p-panel" onSubmit={submit} onChange={() => setSaved(false)}>
        <NumberField label={t.stationForm.price} value={price} onChange={setPrice} min="0.01" max="100" />
        <NumberField
          label={t.stationSettings.sessionFee}
          value={sessionFee}
          onChange={setSessionFee}
          max="1000"
        />
        <NumberField
          label={t.stationSettings.idleFee}
          hint={t.stationSettings.idleHint}
          value={idleFee}
          onChange={setIdleFee}
          max="100"
        />
        <NumberField label={t.stationSettings.grace} value={grace} onChange={setGrace} max="240" step="1" />
        <p className="text-muted">{t.stationSettings.tariffNote}</p>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <button className="button" disabled={busy}>
            {t.common.save}
          </button>
          <SaveStatus saved={saved} error={error} />
        </div>
      </form>
    </section>
  )
}

// Мешканці чи працівники: лише вони бронюють у закритому об'єкті
function Members({ property, onChange }: PartProps) {
  const { t } = useSettings()
  const { busy, error, run } = useAction()
  const [email, setEmail] = useState('')
  // Відкритий об'єкт без списку: пояснювати нічого
  if (property.accessMode === 'public' && property.members.length === 0) return null

  function add(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      await api.addMember(property.id, email)
      setEmail('')
      await onChange()
    })
  }

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.owner.members}</h2>
      <p className="text-muted mb-5">
        {property.accessMode === 'members' ? t.owner.membersHint : t.owner.membersIdle}
      </p>
      <form className="card grid max-w-2xl gap-5 p-panel" onSubmit={add}>
        {property.members.length > 0 && (
          <ul>
            {property.members.map((member) => (
              <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-2.5 wrap-anywhere"
            >
                <span>
                  {member.name}, <span className="text-muted">{member.email}</span>
                </span>
                <button
                  type="button"
                  className="button button--outline"
                  aria-label={`${t.payment.remove}: ${member.name}`}
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api.removeMember(property.id, member.id)
                      await onChange()
                    })
                  }
                >
                  {t.payment.remove}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <label className="field">
            {t.owner.memberEmail}
            <input
              type="email"
              required
              maxLength={255}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button className="button" disabled={busy}>
            {t.owner.addMember}
          </button>
        </div>
        <ErrorText code={error} />
      </form>
    </section>
  )
}
