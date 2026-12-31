import type { City } from '../api'

export interface Point {
  lat: number // широта
  lng: number // довгота
}

// Центри міст, на яких може відкриватися мапа: широта й довгота.
// Такий самий список має сервер (backend/app/cities.py)
export const CITIES: Record<City, [number, number]> = {
  lviv: [49.8397, 24.0297],
  kyiv: [50.4501, 30.5234],
  ivanoFrankivsk: [48.9226, 24.7111],
  ternopil: [49.5535, 25.5948],
  uzhhorod: [48.6208, 22.2879],
  odesa: [46.4825, 30.7233],
  kharkiv: [49.9935, 36.2304],
  dnipro: [48.4647, 35.0462],
}
export const CITY_CODES = Object.keys(CITIES) as City[]

export const cityCenter = (city: City): Point => ({ lat: CITIES[city][0], lng: CITIES[city][1] })

// Відстань між двома точками в кілометрах по прямій (формула гаверсинуса)
export function distanceKm(a: Point, b: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}
