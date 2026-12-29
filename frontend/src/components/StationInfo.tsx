import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import styles from '../pages/StationPage.module.css'
import { ConnectorList } from './ConnectorList'
import { ScheduleText } from './ScheduleText'
import { StatusBadge } from './StatusBadge'

// Довідка про станцію: тариф, графік, конектори
export function StationInfo({ station }: { station: Station }) {
  const { t } = useSettings()
  const format = useFormat()
  const closed = station.connectors.some((c) => c.status === 'closed')
  // Якщо всі конектори несправні, про години роботи краще не стверджувати
  const allFault = station.connectors.every((c) => c.status === 'fault')

  return (
    <aside className={`card ${styles.panel} ${styles.info}`}>
      <div>
        <h2>{t.stationPage.tariff}</h2>
        <p className={styles.price}>
          {format.price(station.pricePerKwh)} {t.station.perKwh}
        </p>
        <p className="muted">{t.stationPage.tariffNote}</p>
      </div>
      <div>
        <h2>{t.stationPage.schedule}</h2>
        <p>
          <ScheduleText schedule={station.schedule} />
        </p>
        {!allFault && (
          <StatusBadge tone={closed ? 'muted' : 'ok'}>
            {closed ? t.stationPage.closedNow : t.stationPage.openNow}
          </StatusBadge>
        )}
      </div>
      <div>
        <h2>{t.stationPage.connectors}</h2>
        <ConnectorList connectors={station.connectors} />
      </div>
    </aside>
  )
}
