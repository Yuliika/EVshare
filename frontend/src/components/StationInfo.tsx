import { AMENITIES, type Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { useFormat } from '../utils/useFormat'
import styles from '../pages/StationPage.module.css'
import { RouteLink } from './AccessInfo'
import { ConnectorList } from './ConnectorList'
import { ScheduleText } from './ScheduleText'
import { StatusBadge } from './StatusBadge'

// Довідка про станцію: тариф, графік, конектори
export function StationInfo({ station }: { station: Station }) {
  const { t } = useSettings()
  const format = useFormat()
  const closed = station.connectors.some((c) => c.status === 'closed')
  const amenities = AMENITIES.filter((item) => station.amenities[item])
  // Якщо всі конектори несправні, про години роботи краще не стверджувати
  const allFault = station.connectors.every((c) => c.status === 'fault')

  return (
    <aside className={`card ${styles.panel} ${styles.info}`}>
      <div>
        <h2>{t.stationPage.tariff}</h2>
        <p className={styles.price}>
          {format.price(station.pricePerKwh)} {t.station.perKwh}
        </p>
        {station.sessionFee > 0 && (
          <p>
            {t.receipt.sessionFee}: {format.money(station.sessionFee)}
          </p>
        )}
        {station.idleFee > 0 && (
          <p>
            {t.receipt.idle}: {format.money(station.idleFee)}/{t.common.min}
          </p>
        )}
        <p className="muted">{t.stationPage.tariffNote}</p>
      </div>
      <div>
        <h2>{t.stationPage.schedule}</h2>
        <p>
          <ScheduleText hours={station.hours} />
        </p>
        {!allFault && (
          <StatusBadge tone={closed ? 'muted' : 'ok'}>
            {closed ? t.stationPage.closedNow : t.stationPage.openNow}
          </StatusBadge>
        )}
      </div>
      {amenities.length > 0 && (
        <div>
          <h2>{t.amenities.title}</h2>
          <p>{amenities.map((item) => t.amenities[item]).join(', ')}</p>
        </div>
      )}
      <div>
        <RouteLink lat={station.lat} lng={station.lng} />
      </div>
      <div>
        <h2>{t.stationPage.connectors}</h2>
        <ConnectorList connectors={station.connectors} />
      </div>
    </aside>
  )
}
