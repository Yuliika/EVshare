import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, type Station } from '../api'
import { useAuth } from '../auth/AuthContext'
import { DataState } from '../components/DataState'
import { SlotPicker, type SlotChoice } from '../components/SlotPicker'
import { StationInfo } from '../components/StationInfo'
import { useSettings } from '../settings/SettingsContext'
import { useApi } from '../utils/useApi'
import { NotFoundPage } from './NotFoundPage'

// Який конектор показати першим: справний, якщо такий є
export const firstConnector = (station: Station) =>
  (station.connectors.find((c) => c.status !== 'fault') ?? station.connectors[0]).id

// Сторінка одного паркомісця: календар і довідка
export function StationPage() {
  const { t, local } = useSettings()
  const { user } = useAuth()
  const navigate = useNavigate()
  const id = Number(useParams().stationId)
  const { data, error, reload } = useApi(
    async () => {
      const station = await api.getStation(id)
      // Закритий об'єкт: дізнаємося, чи є водій у списку мешканців
      const closed = station.property.accessMode === 'members'
      const allowed = !closed || (await api.getProperty(station.property.id)).canBook !== false
      return { station, allowed }
    },
    [id, user?.id],
    30_000,
  )
  const [choice, setChoice] = useState<SlotChoice | null>(null)

  if (error === 'notFound') return <NotFoundPage />
  if (!data) {
    return (
      <div className="content-width py-page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const { station, allowed } = data
  const value = choice ?? { connectorId: firstConnector(station), start: null }
  // Гість теж може натиснути «Забронювати»: спершу потрапить на вхід, а потім назад
  const canBook = !user || user.role === 'driver'

  function book() {
    const query = new URLSearchParams({ connector: String(value.connectorId) })
    if (value.start) query.set('start', value.start)
    navigate(`/stations/${id}/booking?${query}`)
  }

  return (
    <div className="content-width py-page">
      <title>{`EVshare: ${local(station.name)}`}</title>
      <Link className="link" to={`/properties/${station.property.id}`}>
        {t.property.back}
      </Link>
      <h1>{local(station.name)}</h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        {local(station.address)}
        {station.chargingOnly && `. ${t.property.chargingOnly}`}
      </p>

      <div className="mt-8 grid grid-cols-1 items-start gap-6 lg:grid-cols-main">
        <section className="card p-panel-sm">
          <h2 className="mb-5 text-2xl">{t.stationPage.slots}</h2>
          <SlotPicker station={station} value={value} onChange={setChoice} />
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-5">
            {!allowed ? (
              <p>{t.errors.membersOnly}</p>
            ) : canBook ? (
              <>
                <button type="button" className="button" disabled={!value.start} onClick={book}>
                  {t.stationPage.book}
                </button>
                {!value.start && <p className="text-muted">{t.stationPage.bookHint}</p>}
              </>
            ) : (
              <p className="text-muted">{t.stationPage.driversOnly}</p>
            )}
            {canBook && allowed && station.bookingMode === 'manual' && (
              <p className="text-muted">{t.stationPage.manualNote}</p>
            )}
          </div>
        </section>
        <StationInfo station={station} />
      </div>
    </div>
  )
}
