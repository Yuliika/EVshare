import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import type { Point } from '../utils/cities'
import { countFree, stationState } from '../utils/stations'
import { createMap, createPin } from './leaflet'

// Що показати на мапі. Коли змінюється key, мапа переїжджає до нових точок
export interface MapView {
  key: string
  points: Point[]
}

interface Props {
  stations: Station[]
  view: MapView
  me: Point | null // де зараз людина
  selectedId: number | null
  onSelect: (station: Station) => void
  // Скільки пікселів згори та знизу закрито кнопками й висувною панеллю
  padding: { top: number; bottom: number }
}

// Мапа зі станціями. Leaflet сам малює всередині <div>, тому керуємо ним через useEffect
export function StationMap({ stations, view, me, selectedId, onSelect, padding }: Props) {
  const { t, language, local } = useSettings()
  const elementRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const markersRef = useRef(new Map<number, L.Marker>())
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  // Точка не має опинитися під кнопками чи панеллю
  const edges = (side: number): L.FitBoundsOptions => ({
    paddingTopLeft: [side, padding.top + 40],
    paddingBottomRight: [side, padding.bottom + 40],
  })

  // Один раз створюємо мапу, а коли сторінку закривають — прибираємо
  useEffect(() => {
    const map = createMap(elementRef.current!)
    mapRef.current = map
    layerRef.current = L.layerGroup().addTo(map)
    // Розмір міг змінитися (повернули телефон, потягнули вікно): мапі треба про це сказати
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(elementRef.current!)
    return () => {
      observer.disconnect()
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
      marker.on('click', () => onSelectRef.current(station))
      // Клавіша Enter на позначці працює так само, як натискання мишею
      marker.on('keypress', (event) => {
        if ((event as L.LeafletKeyboardEvent).originalEvent.key === 'Enter') onSelectRef.current(station)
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
  }, [stations, selectedId, language])

  // Синя позначка «я тут»
  useEffect(() => {
    if (!me) return
    const marker = L.marker([me.lat, me.lng], {
      icon: createPin('pin--me', '', 22),
      interactive: false,
      keyboard: false,
    }).addTo(mapRef.current!)
    return () => {
      marker.remove()
    }
  }, [me])

  // Інше місто або «біля мене»: показуємо всі потрібні точки
  useEffect(() => {
    if (!view.points.length) return
    mapRef.current!.fitBounds(
      view.points.map((point): L.LatLngTuple => [point.lat, point.lng]),
      { ...edges(40), maxZoom: 14, animate: false },
    )
  }, [view.key])

  // Вибрану станцію завжди видно
  useEffect(() => {
    const station = stations.find((item) => item.id === selectedId)
    if (station) mapRef.current!.panInside([station.lat, station.lng], edges(50))
  }, [selectedId, padding.bottom])

  return <div ref={elementRef} className="map" role="region" aria-label={t.map.mapLabel} />
}
