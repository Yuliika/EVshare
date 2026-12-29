import { useState } from 'react'
import { Link } from 'react-router'
import { countFree, stations, type Station } from '../data/stations'
import { useSettings } from '../settings/SettingsContext'
import styles from './CityScheme.module.css'

// Межі схеми в географічних координатах
const WEST = 30.4
const EAST = 30.66
const NORTH = 50.5
const SOUTH = 50.38

// Перетворює координати станції на місце на схемі (у відсотках)
function position(station: Station) {
  return {
    left: `${((station.lng - WEST) / (EAST - WEST)) * 100}%`,
    top: `${((NORTH - station.lat) / (NORTH - SOUTH)) * 100}%`,
  }
}

// Колір позначки: є вільні / усе зайнято / усе несправне
function pinStyle(station: Station) {
  if (countFree(station) > 0) return styles.pinFree
  if (station.connectors.every((c) => c.status === 'fault')) return styles.pinFault
  return styles.pinBusy
}

// Спрощена схема Києва для головної. Справжня карта буде на сторінці «Карта станцій»
export function CityScheme() {
  const { t, language } = useSettings()
  const [selected, setSelected] = useState(stations[0])

  return (
    <div className={`card ${styles.scheme}`}>
      <div className={styles.map} role="group" aria-label={t.home.schemeLabel}>
        {/* Малюнок: дороги, річка Дніпро й мости */}
        <svg viewBox="0 0 600 440" preserveAspectRatio="none" aria-hidden="true">
          <g fill="none" stroke="var(--map-road)" strokeWidth="5">
            <path d="M0 150 L104 165 L225 205 L300 264" />
            <path d="M265 128 L225 205 L270 348 L285 440" />
            <path d="M104 0 L104 165 Q115 300 270 348 L420 330" />
            <path d="M190 0 L265 128 L300 264 L270 348" />
            <path d="M457 176 L520 0" />
            <path d="M600 110 L457 176 L490 320 L560 440" />
            <path d="M420 330 L490 320 L600 290" />
          </g>
          <path
            d="M300 -20 C310 60 335 110 342 183 S385 330 445 460"
            fill="none"
            stroke="var(--map-water)"
            strokeWidth="46"
          />
          <g fill="none" stroke="var(--map-road)" strokeWidth="5">
            <path d="M265 128 L457 176" />
            <path d="M300 264 L457 176" />
            <path d="M270 348 L490 320" />
          </g>
        </svg>

        {stations.map((station) => (
          <button
            key={station.id}
            type="button"
            className={`${styles.pin} ${pinStyle(station)}`}
            style={position(station)}
            aria-pressed={station.id === selected.id}
            aria-label={`${station.name[language]}. ${t.station.free}: ${countFree(station)} ${t.station.of} ${station.connectors.length}`}
            onClick={() => setSelected(station)}
          >
            {countFree(station)}
          </button>
        ))}
      </div>

      {/* Коротко про обрану станцію */}
      <div className={styles.details} aria-live="polite">
        <div>
          <p className={styles.name}>{selected.name[language]}</p>
          <p className="muted">
            {t.station.free} {countFree(selected)} {t.station.of} {selected.connectors.length},{' '}
            {selected.pricePerKwh.toLocaleString(language)} {t.station.perKwh}
          </p>
        </div>
        <Link to={`/stations/${selected.id}`}>{t.home.openStation}</Link>
      </div>
    </div>
  )
}
