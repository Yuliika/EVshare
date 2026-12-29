import { Link } from 'react-router'
import { api } from '../api'
import { ColumnChart, RowChart } from '../components/Charts'
import { DataState, ErrorText } from '../components/DataState'
import { StationStateBadge } from '../components/StationStateBadge'
import { StatTiles } from '../components/StatTiles'
import { StatusBadge } from '../components/StatusBadge'
import { useSettings } from '../settings/SettingsContext'
import { useAction, useApi } from '../utils/useApi'
import { useFormat } from '../utils/useFormat'
import styles from './AdminPage.module.css'

// Панель адміністратора: головні числа, аварії, графіки, усі станції
export default function AdminPage() {
  const { t, language } = useSettings()
  const format = useFormat()
  const { busy, error: actionError, run } = useAction()
  const { data, error, reload } = useApi(() => api.getAdminOverview(), [], 15_000)

  if (!data) {
    return (
      <div className="container page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { stations, incidents, days } = data
  const connectors = stations.flatMap((station) => station.connectors)
  const working = connectors.filter((c) => c.status !== 'fault').length
  const dayLabel = (date: string) => format.day(`${date}T12:00:00`)
  const whole = (value: number) => format.number(value)

  return (
    <div className="container page">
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

      <section className="section">
        <h2>{t.admin.incidents}</h2>
        <ErrorText code={actionError} />
        {incidents.length === 0 ? (
          <p>{t.admin.noIncidents}</p>
        ) : (
          <table className="table">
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
                  <td data-label={t.common.station}>{item.station.name[language]}</td>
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

      <section className="section">
        <h2>{t.admin.charts}</h2>
        <div className={styles.charts}>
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

      <section className="section">
        <h2>{t.admin.allStations}</h2>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t.common.station}</th>
              <th scope="col">{t.admin.owner}</th>
              <th scope="col">{t.common.status}</th>
              <th scope="col">{t.common.price}</th>
              <th scope="col">{t.owner.sessionCount}</th>
              <th scope="col">{t.admin.revenue}</th>
            </tr>
          </thead>
          <tbody>
            {stations.map((station) => (
              <tr key={station.id}>
                <td data-label={t.common.station}>
                  <Link to={`/stations/${station.id}`}>{station.name[language]}</Link>
                </td>
                <td data-label={t.admin.owner}>{station.ownerName}</td>
                <td data-label={t.common.status}>
                  <StationStateBadge station={station} />
                </td>
                <td data-label={t.common.price}>
                  {format.price(station.pricePerKwh)} {t.station.perKwh}
                </td>
                <td data-label={t.owner.sessionCount}>{station.sessionCount}</td>
                <td data-label={t.admin.revenue}>{format.money(station.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={styles.stationsChart}>
          <RowChart
            title={t.admin.stationsChart}
            note={t.admin.stationsChartNote}
            labelTitle={t.common.station}
            items={stations.map((s) => ({ id: s.id, label: s.name[language], value: s.revenue }))}
            format={whole}
          />
        </div>
      </section>
    </div>
  )
}
