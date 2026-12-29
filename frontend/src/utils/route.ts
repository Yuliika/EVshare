import type { RouteApp } from '../api'

// Програми для маршруту. Назви — торгові марки, тож не перекладаємо
export const ROUTE_APPS: Record<RouteApp, string> = {
  google: 'Google Maps',
  waze: 'Waze',
  apple: 'Apple Maps',
}

// Посилання, яке відкриває маршрут до точки
export function routeUrl(app: RouteApp, lat: number, lng: number) {
  const point = `${lat},${lng}`
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${point}`,
    waze: `https://waze.com/ul?ll=${point}&navigate=yes`,
    apple: `https://maps.apple.com/?daddr=${point}`,
  }[app]
}
