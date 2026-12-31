import { Link } from 'react-router'
import { api } from '../api'
import { ColumnChart, RowChart } from '../components/Charts'
import { DataState, ErrorText } from '../components/DataState'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatTiles } from '../components/StatTiles'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { groupByProperty, propertyPorts } from '../utils/stations'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'

// Панель адміністратора: головні числа, аварії, графіки, усі об'єкти
export default function AdminPage() {
  const { t, local } = useSettings()
  const format = useFormat()
  const { busy, error: actionError, run } = useAction()
  const { data, error, reload } = useApi(() => api.getAdminOverview(), [], 15_000)

  if (!data) {
    return (
      <div className="content-width py-page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { stations, incidents, days } = data
  const properties = groupByProperty(stations)
  const connectors = stations.flatMap((station) => station.connectors)
  const working = connectors.filter((c) => c.status !== 'fault').length
  const dayLabel = (date: string) => format.day(`${date}T12:00:00`)
  const whole = (value: number) => format.number(value)

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${t.pages.admin}`}</title>
      <h1>{t.pages.admin}</h1>
      <StatTiles
        items={[
          { label: t.admin.stationCount, value: String(stations.length) },
          { label: t.admin.working, value: `${working} ${t.station.of} ${connectors.length}` },
          {
            label: t.admin.openIncidents,
            value: String(incidents.filter((item) => !item.resolvedAt).length),
          },
          { label: t.admin.users, value: String(data.userCount) },
        ]}
      />

      <section className="mt-section">
        <h2 className="mb-5">{t.admin.incidents}</h2>
        <ErrorText code={actionError} />
        {incidents.length === 0 ? (
          <p>{t.admin.noIncidents}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t.common.station}</th>
                <th scope="col">{t.common.connector}</th>
                <th scope="col">{t.admin.problem}</th>
                <th scope="col">{t.admin.opened}</th>
                <th scope="col">{t.common.status}</th>
                <th scope="col">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((item) => (
                <tr key={item.id}>
                  <td data-label={t.common.station}>{local(item.station.name)}</td>
                  <td data-label={t.common.connector}>
                    {item.connector.type}, №{item.connector.id}
                  </td>
                  <td data-label={t.admin.problem}>{t.admin.codes[item.code]}</td>
                  <td data-label={t.admin.opened}>{format.dateTime(item.openedAt)}</td>
                  <td data-label={t.common.status}>
                    {item.resolvedAt ? (
                      <StatusBadge tone="muted">
                        {t.admin.resolved} {format.dateTime(item.resolvedAt)}
                      </StatusBadge>
                    ) : (
                      <StatusBadge tone="danger">{t.admin.active}</StatusBadge>
                    )}
                  </td>
                  <td>
                    {!item.resolvedAt && (
                      <button
                        type="button"
                        className="button button--outline"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api.resolveIncident(item.id)
                            await reload()
                          })
                        }
                      >
                        {t.admin.resolve}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="mt-section">
        <h2 className="mb-5">{t.admin.charts}</h2>
        <div className="grid grid-cols-wide items-start gap-5">
          <ColumnChart
            title={t.admin.energyChart}
            labelTitle={t.common.date}
            items={days.map((day) => ({ label: dayLabel(day.date), value: day.energyKwh }))}
            format={whole}
          />
          <ColumnChart
            title={t.admin.revenueChart}
            labelTitle={t.common.date}
            items={days.map((day) => ({ label: dayLabel(day.date), value: day.revenue }))}
            format={whole}
          />
        </div>
      </section>

      <section className="mt-section">
        <h2 className="mb-5">{t.admin.allStations}</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">{t.admin.property}</th>
              <th scope="col">{t.admin.owner}</th>
              <th scope="col">{t.common.status}</th>
              <th scope="col">{t.common.price}</th>
              <th scope="col">{t.owner.sessionCount}</th>
              <th scope="col">{t.admin.revenue}</th>
            </tr>
          </thead>
          <tbody>
            {properties.map((property) => (
              <tr key={property.id}>
                <td data-label={t.admin.property}>
                  <Link to={`/properties/${property.id}`}>{local(property.name)}</Link>
                </td>
                <td data-label={t.admin.owner}>{property.stations[0].ownerName}</td>
                <td data-label={t.common.status}>
                  <StationStateBadge station={propertyPorts(property)} />
                </td>
                <td data-label={t.common.price}>
                  {t.map.powerFrom} {format.price(Math.min(...property.stations.map((s) => s.pricePerKwh)))}{' '}
                  {t.station.perKwh}
                </td>
                <td data-label={t.owner.sessionCount}>{property.sessionCount}</td>
                <td data-label={t.admin.revenue}>{format.money(property.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-8">
          <RowChart
            title={t.admin.stationsChart}
            note={t.admin.stationsChartNote}
            labelTitle={t.admin.property}
            items={properties.map((s) => ({ id: s.id, label: local(s.name), value: s.revenue }))}
            format={whole}
          />
        </div>
      </section>
    </div>
  )
}
