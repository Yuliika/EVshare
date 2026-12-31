import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, type User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { Avatar } from '../components/Avatar'
import { CarFields, chargingInput, chargingOf } from '../components/CarFields'
import { DataState } from '../components/DataState'
import { SaveStatus } from '../components/SaveStatus'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatTiles } from '../components/StatTiles'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { propertyPorts } from '../utils/stations'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { useSaver } from '../utils/useSaver'

// Профіль: фото, дані й коротке зведення, яке залежить від ролі
export function ProfilePage() {
  const { t } = useSettings()
  const { user } = useAuth()
  if (!user) return null

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.profile}`}</title>
      <h1>{t.pages.profile}</h1>
      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <PhotoCard user={user} />
        <DataForm user={user} />
      </div>
      {user.role === 'driver' && <DriverHistory />}
      {user.role === 'owner' && <OwnerProperties />}
      {user.role === 'admin' && <SystemSummary />}
    </div>
  )
}

// Аватарка, ім'я, роль, пошта
function PhotoCard({ user }: { user: User }) {
  const { t } = useSettings()
  const { busy, saved, error, send } = useSaver()
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="card grid grid-cols-1 justify-items-center gap-4 px-5 py-7 text-center">
      <Avatar user={user} large />
      <div className="max-w-full min-w-0">
        <h2 className="text-2xl wrap-anywhere">{user.name}</h2>
        <p className="text-muted">{t.roles[user.role]}</p>
        <p className="wrap-anywhere">
          <bdi>{user.email}</bdi>
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = '' // щоб той самий файл можна було вибрати знову
          if (file) send(() => api.uploadAvatar(file))
        }}
      />
      <div className="flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          className="button button--outline"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {t.profile.upload}
        </button>
        {user.avatarUrl && (
          <button
            type="button"
            className="button button--danger"
            disabled={busy}
            onClick={() => send(api.deleteAvatar)}
          >
            {t.profile.removePhoto}
          </button>
        )}
      </div>
      <p className="text-muted">{t.profile.photoHint}</p>
      <SaveStatus saved={saved} error={error} />
    </section>
  )
}

// Ім'я, телефон і авто (для водія та власника)
function DataForm({ user }: { user: User }) {
  const { t } = useSettings()
  const { busy, saved, error, send, clear } = useSaver()
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone)
  const [brand, setBrand] = useState(user.carBrand)
  const [model, setModel] = useState(user.carModel)
  const [battery, setBattery] = useState(String(user.batteryKwh))
  const [charging, setCharging] = useState(() => chargingOf(user))
  const hasCar = user.role !== 'admin'

  function submit(event: FormEvent) {
    event.preventDefault()
    const car = { carBrand: brand, carModel: model, ...chargingInput(charging) }
    send(() =>
      api.updateProfile({ name, phone, batteryKwh: Number(battery), ...(hasCar ? car : {}) }),
    )
  }

  return (
    <form className={"card grid gap-5 p-panel"} onSubmit={submit} onChange={clear}>
      <h2 className="text-2xl">{t.profile.data}</h2>
      <label className="field">
        {t.auth.name}
        <input
          required
          maxLength={60}
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="field">
        {t.profile.phone}
        <input
          type="tel"
          dir="ltr"
          maxLength={20}
          autoComplete="tel"
          placeholder="+380 67 123 45 67"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
        {user.phone && (
          <small>
            {user.phoneVerified ? (
              <StatusBadge tone="ok">{t.security.verified}</StatusBadge>
            ) : (
              <Link className="link" to="/settings?section=security">{t.security.verifyLink}</Link>
            )}
          </small>
        )}
      </label>

      {hasCar && (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-2 font-label">{t.car.title}</legend>
          {user.role === 'owner' && <p className="text-muted">{t.profile.carOptional}</p>}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <label className="field">
              {t.car.brand}
              <input maxLength={40} value={brand} onChange={(e) => setBrand(e.target.value)} />
            </label>
            <label className="field">
              {t.car.model}
              <input maxLength={40} value={model} onChange={(e) => setModel(e.target.value)} />
            </label>
          </div>
          <CarFields value={charging} onChange={setCharging} />
          <label className="field">
            {t.profile.battery}
            <input
              type="number"
              required
              min="10"
              max="250"
              step="0.1"
              value={battery}
              onChange={(event) => setBattery(event.target.value)}
            />
            <small>{t.profile.batteryHint}</small>
          </label>
        </fieldset>
      )}

      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <button className="button" disabled={busy}>
          {t.common.save}
        </button>
        <SaveStatus saved={saved} error={error} />
      </div>
    </form>
  )
}

// Останні п'ять зарядок водія
function DriverHistory() {
  const { t, local } = useSettings()
  const format = useFormat()
  const { data, error, reload } = useApi(() => api.getMySessions(), [])

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.profile.history}</h2>
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />
      {data?.length === 0 && <p>{t.bookings.noSessions}</p>}
      <ul className="mb-4 grid gap-3">
        {data?.slice(0, 5).map((session) => (
          <li key={session.id} className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5">
            <div>
              <strong>{local(session.station.name)}</strong>
              <p className="text-muted">{format.dateTime(session.startedAt)}</p>
            </div>
            <div className="text-end">
              <strong>{format.money(session.cost)}</strong>
              <p className="text-muted">{format.energy(session.energyKwh)}</p>
            </div>
          </li>
        ))}
      </ul>
      {data && data.length > 0 && <Link className="link" to="/bookings">{t.profile.allHistory}</Link>}
    </section>
  )
}

// Об'єкти власника: адреса й вільні порти
function OwnerProperties() {
  const { t, local } = useSettings()
  const { data, error, reload } = useApi(() => api.getMyProperties(), [])

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.owner.properties}</h2>
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />
      {data?.length === 0 && <p>{t.owner.noProperties}</p>}
      <ul className="mb-4 grid gap-3">
        {data?.map((property) => (
          <li key={property.id} className="card flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5">
            <div>
              <Link className="link" to={`/owner/properties/${property.id}`}>
                <strong>{local(property.name)}</strong>
              </Link>
              <p className="text-muted">{local(property.address)}</p>
            </div>
            {property.stations.length > 0 && <StationStateBadge station={propertyPorts(property)} />}
          </li>
        ))}
      </ul>
      <Link className="link" to="/owner">{t.pages.owner}</Link>
    </section>
  )
}

// Головні числа системи для адміністратора
function SystemSummary() {
  const { t } = useSettings()
  const format = useFormat()
  const { data, error, reload } = useApi(() => api.getAdminOverview(), [])

  return (
    <section className="mt-section">
      <h2 className="mb-5">{t.profile.summary}</h2>
      <DataState loading={!data} error={data ? null : error} onRetry={reload} />
      {data && (
        <StatTiles
          items={[
            { label: t.admin.stationCount, value: String(data.stations.length) },
            { label: t.admin.users, value: String(data.userCount) },
            {
              label: t.admin.openIncidents,
              value: String(data.incidents.filter((item) => !item.resolvedAt).length),
            },
            {
              label: `${t.admin.revenue}, ${t.admin.charts}`,
              value: format.money(data.days.reduce((sum, day) => sum + day.revenue, 0)),
            },
          ]}
        />
      )}
      <p className="mt-4">
        <Link className="link" to="/admin">{t.pages.admin}</Link>
      </p>
    </section>
  )
}
