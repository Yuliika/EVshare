import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { createMap, createPin } from './leaflet'

interface Props {
  lat: number
  lng: number
  label: string
  onChange: (lat: number, lng: number) => void
}

// Маленька карта: натискання ставить позначку в потрібному місці
export function LocationPicker({ lat, lng, label, onChange }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    // Коліщатко миші прокручує сторінку, а не масштабує карту
    const map = createMap(elementRef.current!, { center: [lat, lng], scrollWheelZoom: false })
    markerRef.current = L.marker([lat, lng], {
      icon: createPin('pin--free'),
      interactive: false,
      keyboard: false,
    }).addTo(map)
    map.on('click', ({ latlng }) => {
      const point = latlng.wrap()
      onChangeRef.current(Number(point.lat.toFixed(5)), Number(point.lng.toFixed(5)))
    })
    return () => {
      map.remove()
    }
  }, [])

  useEffect(() => {
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) markerRef.current?.setLatLng([lat, lng])
  }, [lat, lng])

  return <div ref={elementRef} className="map h-64 rounded-card border border-line" role="region" aria-label={label} />
}
