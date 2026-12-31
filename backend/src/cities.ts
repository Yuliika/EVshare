// Міста, у яких є станції. Назви різними мовами лежать у словниках сайту
export const CITIES = [
  'lviv', 'kyiv', 'ivanoFrankivsk', 'ternopil', 'uzhhorod', 'odesa', 'kharkiv', 'dnipro',
] as const
export type City = (typeof CITIES)[number]

// Центри міст: широта й довгота. Такий самий список має сайт (frontend/src/utils/cities.ts)
export const CENTERS: Record<City, [number, number]> = {
  lviv: [49.8397, 24.0297],
  kyiv: [50.4501, 30.5234],
  ivanoFrankivsk: [48.9226, 24.7111],
  ternopil: [49.5535, 25.5948],
  uzhhorod: [48.6208, 22.2879],
  odesa: [46.4825, 30.7233],
  kharkiv: [49.9935, 36.2304],
  dnipro: [48.4647, 35.0462],
}

// Місто, центр якого найближче до точки
export function nearestCity(lat: number, lng: number): City {
  // Що далі від екватора, то коротший градус довготи
  const shrink = Math.cos((lat * Math.PI) / 180)
  const distance = (city: City) =>
    (lat - CENTERS[city][0]) ** 2 + ((lng - CENTERS[city][1]) * shrink) ** 2
  return CITIES.reduce((best, city) => (distance(city) < distance(best) ? city : best))
}
