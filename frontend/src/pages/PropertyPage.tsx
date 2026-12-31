import { Link, useLocation, useParams } from 'react-router'
import { api, type Property } from '../api'
import { useAuth } from '../auth/AuthContext'
import { RouteLink } from '../components/AccessInfo'
import { DataState } from '../components/DataState'
import { ParkingPlan } from '../components/ParkingPlan'
import { PropertyArt } from '../components/PropertyArt'
import { QueuePanel } from '../components/QueuePanel'
import { StationStateBadge } from '../components/StationStateBadge'
import { useSettings } from '../settings/SettingsContext'
import { propertyPorts } from '../utils/stations'
import { useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import { NotFoundPage } from './NotFoundPage'

// Сторінка об'єкта: схема паркінгу, черга, правила доступу й тариф
export function PropertyPage() {
  const { t, local } = useSettings()
  const { user } = useAuth()
  const { pathname } = useLocation()
  const id = Number(useParams().propertyId)
  const { data: property, error, reload } = useApi(() => api.getProperty(id), [id, user?.id], 10_000)

  if (error === 'notFound') return <NotFoundPage />
  if (!property) {
    return (
      <div className="content-width py-page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${local(property.name)}`}</title>
      <Link className="link" to={`/map?city=${property.city}`}>
        {t.stationPage.backToMap}
      </Link>
      <div className="mt-3 grid grid-cols-1 items-center gap-6 lg:grid-cols-main">
        <div>
          <h1>{local(property.name)}</h1>
          <p className="mt-3 max-w-2xl text-lg text-muted">
            {t.property[property.type]}, {local(property.address)}
          </p>
        </div>
        <div className="card relative aspect-[320/120] overflow-hidden">
          <PropertyArt id={property.id} type={property.type} />
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-main">
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <section className="card p-panel-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-2xl">{t.property.plan}</h2>
              {property.stations.length > 0 && <StationStateBadge station={propertyPorts(property)} />}
            </div>
            {property.stations.length > 0 ? (
              <>
                <p className="mt-2 mb-5 text-muted">{t.property.planHint}</p>
                <ParkingPlan stations={property.stations} />
              </>
            ) : (
              <p className="mt-5">{t.property.noSpots}</p>
            )}
          </section>

          {property.stations.length > 0 && (!user || user.role === 'driver') && (
            <section className="card p-panel-sm">
              <h2 className="mb-2 text-2xl">{t.queue.title}</h2>
              <p className="mb-5 text-muted">{t.queue.text}</p>
              {!user ? (
                <Link to="/login" state={{ from: pathname }} className="button button--outline">
                  {t.pages.login}
                </Link>
              ) : property.canBook ? (
                <QueuePanel property={property} />
              ) : (
                <p>{t.errors.membersOnly}</p>
              )}
            </section>
          )}
        </div>
        <Info property={property} />
      </div>
    </div>
  )
}

// Довідка праворуч: опис, правила, тариф
function Info({ property }: { property: Property }) {
  const { t, local } = useSettings()
  const format = useFormat()
  const { stations } = property

  // «12–15», якщо в місць різні числа, або просто «12»
  const range = (values: number[]) =>
    [...new Set([Math.min(...values), Math.max(...values)])].map(format.price).join('–')

  return (
    <aside className="card p-panel-sm grid gap-6">
      {local(property.description) && <p>{local(property.description)}</p>}
      <div>
        <h2 className="mb-1.5 text-h3">{t.property.rules}</h2>
        <p>
          <strong>{t.property[property.accessMode]}</strong>
        </p>
        <p className="text-muted">
          {property.accessMode === 'public' ? t.property.publicText : t.property.membersText}
        </p>
        {property.canBook === false && <p className="font-label text-danger-text">{t.errors.membersOnly}</p>}
        {property.hasGateCode && <p className="text-muted">{t.property.gateNote}</p>}
      </div>
      {stations.length > 0 && (
        <div>
          <h2 className="mb-1.5 text-h3">{t.stationPage.tariff}</h2>
          <p className="text-3xl font-bold">
            {range(stations.map((station) => station.pricePerKwh))} {t.station.perKwh}
          </p>
          <p>
            {t.receipt.idle}: {range(stations.map((station) => station.idleFee))} ₴/{t.common.min}
          </p>
          <p>
            {t.property.grace}: {range(stations.map((station) => station.graceMinutes))} {t.common.min}
          </p>
          <p className="text-muted">{t.property.idleNote}</p>
        </div>
      )}
      <div>
        <RouteLink lat={property.lat} lng={property.lng} />
      </div>
    </aside>
  )
}
