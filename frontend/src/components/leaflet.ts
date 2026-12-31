// Спільні налаштування карти Leaflet для карти станцій і форми власника
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CITIES } from '../utils/cities'

// Створює карту в переданому елементі. Малюнок карти надає OpenStreetMap
export function createMap(element: HTMLElement, options?: L.MapOptions) {
  const map = L.map(element, { center: CITIES.lviv, zoom: 12, ...options })
  map.attributionControl.setPrefix(false)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map)
  return map
}

// Кругла позначка; її кольори описано в global.css (клас pin)
export function createPin(className: string, text = '', size = 44) {
  return L.divIcon({ className: `pin ${className}`, html: text, iconSize: [size, size] })
}
