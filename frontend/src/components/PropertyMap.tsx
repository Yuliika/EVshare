import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { Property } from '../api'
import { useSettings } from '../settings/SettingsContext'
import type { Point } from '../utils/cities'
import { countFree, propertyPorts, stationState } from '../utils/stations'
import { createMap, createPin } from './leaflet'

// Що показати на мапі. Коли змінюється key, мапа переїжджає до нових точок
export interface MapView {
  key: string
  points: Point[]
}

interface Props {
  properties: Property[]
  view: MapView
  me: Point | null // де зараз людина
  selectedId: number | null
  onSelect: (property: Property) => void
  // Скільки пікселів згори та знизу закрито кнопками й висувною панеллю
  padding: { top: number; bottom: number }
}

// Мапа об'єктів. Число на позначці — скільки портів вільно.
// Leaflet сам малює всередині <div>, тому керуємо ним через useEffect
export function PropertyMap({ properties, view, me, selectedId, onSelect, padding }: Props) {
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

  // Оновлюємо позначки, коли змінився список об'єктів, вибір або мова
  useEffect(() => {
    const layer = layerRef.current!
    const markers = markersRef.current
    const focusedId = [...markers].find(([, m]) => m.getElement() === document.activeElement)?.[0]
    layer.clearLayers()
    markers.clear()

    for (const property of properties) {
      const ports = propertyPorts(property)
      const selected = property.id === selectedId
      const className = `pin--${stationState(ports)} ${selected ? 'pin--selected' : ''}`
      const marker = L.marker([property.lat, property.lng], {
        icon: createPin(className, String(countFree(ports))),
        zIndexOffset: selected ? 1000 : 0,
      })
      marker.on('click', () => onSelectRef.current(property))
      // Клавіша Enter на позначці працює так само, як натискання мишею
      marker.on('keypress', (event) => {
        if ((event as L.LeafletKeyboardEvent).originalEvent.key === 'Enter') onSelectRef.current(property)
      })
      marker.addTo(layer)
      markers.set(property.id, marker)
      const element = marker.getElement()
      element?.setAttribute(
        'aria-label',
        `${local(property.name)}. ${t.property.freePorts}: ${countFree(ports)} ${t.station.of} ${ports.connectors.length}`,
      )
      if (property.id === focusedId) element?.focus({ preventScroll: true })
    }
  }, [properties, selectedId, language])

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

  // Вибраний об'єкт завжди видно
  useEffect(() => {
    const property = properties.find((item) => item.id === selectedId)
    if (property) mapRef.current!.panInside([property.lat, property.lng], edges(50))
  }, [selectedId, padding.bottom])

  return <div ref={elementRef} className="map map--page" role="region" aria-label={t.map.mapLabel} />
}
