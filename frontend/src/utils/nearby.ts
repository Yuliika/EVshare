import type { Station } from '../api'
import { distanceKm, type Point } from './cities'

const NEAR_KM = 40 // що вважаємо «поруч»
const FAR_COUNT = 6 // скільки найближчих показати, коли поруч нічого немає

// Станції від найближчої до найдальшої
export const byDistance = (stations: Station[], from: Point) =>
  [...stations].sort((a, b) => distanceKm(a, from) - distanceKm(b, from))

// Станції біля людини. far = true: поруч нічого немає, тож віддаємо найближчі з інших міст
export function nearbyStations(stations: Station[], from: Point) {
  const sorted = byDistance(stations, from)
  const near = sorted.filter((station) => distanceKm(station, from) <= NEAR_KM)
  return near.length ? { stations: near, far: false } : { stations: sorted.slice(0, FAR_COUNT), far: true }
}
