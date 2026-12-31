import type { Booking } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useSettings } from '../settings/SettingsContext'
import { routeUrl } from '../utils/route'

// Як дістатися станції: маршрут, інструкція заїзду й код шлагбаума.
// Код сервер надсилає лише для підтвердженого бронювання
export function AccessInfo({ booking }: { booking: Booking }) {
  const { t } = useSettings()
  const { access } = booking

  return (
    <>
      {access?.instructions && (
        <p>
          <strong>{t.access.title}:</strong> {access.instructions}
        </p>
      )}
      {access?.gateCode && (
        <p>
          <strong>{t.access.gateCode}:</strong> <bdi dir="ltr">{access.gateCode}</bdi>
        </p>
      )}
      <p>
        <RouteLink {...booking.station} />
      </p>
    </>
  )
}

// Відкриває маршрут у програмі, яку вибрано в налаштуваннях
export function RouteLink({ lat, lng }: { lat: number; lng: number }) {
  const { t } = useSettings()
  const { user } = useAuth()
  return (
    <a className="link" href={routeUrl(user?.routeApp ?? 'google', lat, lng)} target="_blank" rel="noreferrer">
      {t.access.route}
    </a>
  )
}
