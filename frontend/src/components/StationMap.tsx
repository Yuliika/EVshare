import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { City, Station } from '../api'
import { CITIES, isNearCity } from '../utils/cities'
import { useSettings } from '../settings/SettingsContext'
import { countFree, stationState } from '../utils/stations'
import { createMap, createPin } from './leaflet'

interface Props {
  stations: Station[]
  city: City // на якому місті відкрити карту
  selectedId: number | null
  onSelect: (id: number) => void
}

// Карта зі станціями. Leaflet сам малює всередині <div>, тому керуємо ним через useEffect
export function StationMap({ stations, city, selectedId, onSelect }: Props) {
  const { t, language, local } = useSettings()
  const elementRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const markersRef = useRef(new Map<number, L.Marker>())
  const fittedRef = useRef(false)

  // Один раз створюємо карту, а коли сторінку закривають — прибираємо
  useEffect(() => {
    const map = createMap(elementRef.current!)
    mapRef.current = map
    layerRef.current = L.layerGroup().addTo(map)
    fittedRef.current = false
    return () => {
      map.remove()
    }
  }, [])

  // Оновлюємо позначки, коли змінився список станцій, вибір або мова
  useEffect(() => {
    const layer = layerRef.current!
    const markers = markersRef.current
    const focusedId = [...markers].find(([, m]) => m.getElement() === document.activeElement)?.[0]
    layer.clearLayers()
    markers.clear()

    for (const station of stations) {
      const selected = station.id === selectedId
      const className = `pin--${stationState(station)} ${selected ? 'pin--selected' : ''}`
      const marker = L.marker([station.lat, station.lng], {
        icon: createPin(className, String(countFree(station))),
        zIndexOffset: selected ? 1000 : 0,
      })
      marker.on('click', () => onSelect(station.id))
      // Клавіша Enter на позначці працює так само, як натискання мишею
      marker.on('keypress', (event) => {
        if ((event as L.LeafletKeyboardEvent).originalEvent.key === 'Enter') onSelect(station.id)
      })
      marker.addTo(layer)
      markers.set(station.id, marker)
      const element = marker.getElement()
      element?.setAttribute(
        'aria-label',
        `${local(station.name)}. ${t.station.free}: ${countFree(station)} ${t.station.of} ${station.connectors.length}`,
      )
      if (station.id === focusedId) element?.focus({ preventScroll: true })
    }

    // Першого разу показуємо всі станції вибраного міста, а якщо їх немає — саме місто
    if (!fittedRef.current && stations.length) {
      const near = stations.filter((station) => isNearCity(city, station))
      const points = near.map((s): L.LatLngTuple => [s.lat, s.lng])
      if (points.length) {
        mapRef.current!.fitBounds(points, { padding: [45, 45], maxZoom: 14, animate: false })
      } else {
        mapRef.current!.setView(CITIES[city], 12, { animate: false })
      }
      fittedRef.current = true
    }
  }, [stations, selectedId, language])

  return <div ref={elementRef} className="map" role="region" aria-label={t.map.mapLabel} />
}
