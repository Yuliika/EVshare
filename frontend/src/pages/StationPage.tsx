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
import styles from './StationPage.module.css'

// Який конектор показати першим: справний, якщо такий є
export const firstConnector = (station: Station) =>
  (station.connectors.find((c) => c.status !== 'fault') ?? station.connectors[0]).id

// Сторінка станції
export function StationPage() {
  const { t, language } = useSettings()
  const { user } = useAuth()
  const navigate = useNavigate()
  const id = Number(useParams().stationId)
  const { data: station, error, reload } = useApi(() => api.getStation(id), [id], 30_000)
  const [choice, setChoice] = useState<SlotChoice | null>(null)

  if (error === 'notFound') return <NotFoundPage />
  if (!station) {
    return (
      <div className="container page">
        <DataState loading error={error} onRetry={reload} />
      </div>
    )
  }

  const value = choice ?? { connectorId: firstConnector(station), start: null }
  // Гість теж може натиснути «Забронювати»: спершу потрапить на вхід, а потім назад
  const canBook = !user || user.role === 'driver'

  function book() {
    const query = new URLSearchParams({ connector: String(value.connectorId) })
    if (value.start) query.set('start', value.start)
    navigate(`/stations/${id}/booking?${query}`)
  }

  return (
    <div className="container page">
      <title>{`EVshare: ${station.name[language]}`}</title>
      <Link to="/map">{t.stationPage.backToMap}</Link>
      <h1>{station.name[language]}</h1>
      <p className="lead">{station.address[language]}</p>

      <div className={styles.layout}>
        <section className={`card ${styles.panel}`}>
          <h2>{t.stationPage.slots}</h2>
          <SlotPicker station={station} value={value} onChange={setChoice} />
          <div className={styles.action}>
            {canBook ? (
              <>
                <button type="button" className="button" disabled={!value.start} onClick={book}>
                  {t.stationPage.book}
                </button>
                {!value.start && <p className="muted">{t.stationPage.bookHint}</p>}
              </>
            ) : (
              <p className="muted">{t.stationPage.driversOnly}</p>
            )}
          </div>
        </section>
        <StationInfo station={station} />
      </div>
    </div>
  )
}
