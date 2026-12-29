import type { City } from '../api'

// Центри міст, на яких може відкриватися карта: широта й довгота
export const CITIES: Record<City, [number, number]> = {
  lviv: [49.8397, 24.0297],
  kyiv: [50.4501, 30.5234],
  odesa: [46.4825, 30.7233],
  dnipro: [48.4647, 35.0462],
  kharkiv: [49.9935, 36.2304],
  ivanoFrankivsk: [48.9226, 24.7111],
}
export const CITY_CODES = Object.keys(CITIES) as City[]

// Чи близько точка до міста: приблизно 40 км у кожен бік
export function isNearCity(city: City, point: { lat: number; lng: number }) {
  const [lat, lng] = CITIES[city]
  return Math.abs(point.lat - lat) < 0.4 && Math.abs(point.lng - lng) < 0.6
}
