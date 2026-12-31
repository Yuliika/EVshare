import { distanceKm, type Point } from './cities'

const NEAR_KM = 40 // що вважаємо «поруч»
const FAR_COUNT = 6 // скільки найближчих показати, коли поруч нічого немає

// Об'єкти від найближчої до найдальшої
export const byDistance = <T extends Point>(places: T[], from: Point) =>
  [...places].sort((a, b) => distanceKm(a, from) - distanceKm(b, from))

// Об'єкти біля людини. far = true: поруч нічого немає, тож віддаємо найближчі з інших міст
export function nearbyPlaces<T extends Point>(places: T[], from: Point) {
  const sorted = byDistance(places, from)
  const near = sorted.filter((place) => distanceKm(place, from) <= NEAR_KM)
  return near.length ? { places: near, far: false } : { places: sorted.slice(0, FAR_COUNT), far: true }
}
