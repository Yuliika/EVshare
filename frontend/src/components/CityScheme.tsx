import { useState } from 'react'
import { Link } from 'react-router'
import type { Station } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { countFree, stationState } from '../utils/stations'
import { useFormat } from '../utils/useFormat'
import styles from './CityScheme.module.css'

// Межі схеми в географічних координатах
const WEST = 23.93
const EAST = 24.12
const NORTH = 49.875
const SOUTH = 49.785

// Перетворює координати станції на місце на схемі (у відсотках)
function position(station: Station) {
  return {
    left: `${((station.lng - WEST) / (EAST - WEST)) * 100}%`,
    top: `${((NORTH - station.lat) / (NORTH - SOUTH)) * 100}%`,
  }
}

// Чи поміщається станція на схему: власник міг додати її в іншому місті
const isInside = ({ lat, lng }: Station) =>
  lat > SOUTH && lat < NORTH && lng > WEST && lng < EAST

// Спрощена схема Львова для головної. Справжня карта — на сторінці «Карта станцій»
export function CityScheme({ stations }: { stations: Station[] }) {
  const { t, language } = useSettings()
  const format = useFormat()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const visible = stations.filter(isInside)
  const selected = visible.find((station) => station.id === selectedId) ?? visible[0]

  return (
    <div className={`card ${styles.scheme}`}>
      <div className={styles.map} role="group" aria-label={t.home.schemeLabel}>
        {/* Малюнок: парки, вулиці від центру до районів і кільцева дорога */}
        <svg viewBox="0 0 600 440" preserveAspectRatio="none" aria-hidden="true">
          <g fill="var(--map-park)">
            <path d="M285 225 Q325 210 345 245 T335 310 Q300 320 288 280 Z" />
            <path d="M365 70 Q420 50 455 85 T430 135 Q385 145 365 115 Z" />
            <path d="M500 230 Q560 200 620 225 L620 350 Q550 360 515 310 Z" />
            <path d="M60 60 Q115 40 145 75 T115 130 Q65 130 60 60 Z" />
          </g>
          <g fill="none" stroke="var(--map-road)" strokeWidth="5">
            <path d="M0 200 L142 186 L319 164 L436 181 L600 160" />
            <path d="M250 -10 L284 49 L319 164 L365 270 L398 391 L430 450" />
            <path d="M319 164 L221 254 L120 360 L60 450" />
            <path d="M142 186 Q170 85 284 49 Q400 75 436 181 Q455 300 398 391 Q290 360 221 254 Q165 235 142 186" />
            <path d="M284 49 L440 -10" />
            <path d="M398 391 L600 420" />
          </g>
        </svg>

        {visible.map((station) => (
          <button
            key={station.id}
            type="button"
            className={`pin pin--${stationState(station)} ${styles.pin}`}
            style={position(station)}
            aria-pressed={station.id === selected?.id}
            aria-label={`${station.name[language]}. ${t.station.free}: ${countFree(station)} ${t.station.of} ${station.connectors.length}`}
            onClick={() => setSelectedId(station.id)}
          >
            {countFree(station)}
          </button>
        ))}
      </div>

      {/* Коротко про обрану станцію */}
      {selected && (
        <div className={styles.details} aria-live="polite">
          <div>
            <p className={styles.name}>{selected.name[language]}</p>
            <p className="muted">
              {t.station.free} {countFree(selected)} {t.station.of} {selected.connectors.length},{' '}
              {format.price(selected.pricePerKwh)} {t.station.perKwh}
            </p>
          </div>
          <Link to={`/stations/${selected.id}`}>{t.home.openStation}</Link>
        </div>
      )}
    </div>
  )
}
