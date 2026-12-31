import type { City } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { CITY_CODES } from '../utils/cities'
import type { useMyLocation } from '../utils/useMyLocation'
import styles from './CityBar.module.css'
import { Icon } from './Icon'

interface Props {
  city: City | null // null — вибрано «Біля мене»
  my: ReturnType<typeof useMyLocation>
  onCity: (city: City) => void
  onNearMe: () => void
}

// Вибір міста й кнопка «Моє місцеположення»
export function CityBar({ city, my, onCity, onNearMe }: Props) {
  const { t } = useSettings()

  return (
    <div className={styles.bar}>
      <label className={styles.city}>
        <Icon name="pin" size={20} />
        <span className="visually-hidden">{t.stationForm.city}</span>
        <select
          value={city ?? 'near'}
          onChange={(event) => {
            if (event.target.value === 'near') onNearMe()
            else onCity(event.target.value as City)
          }}
        >
          {my.point && <option value="near">{t.map.nearMe}</option>}
          {CITY_CODES.map((code) => (
            <option key={code} value={code}>
              {t.settings.cities[code]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={styles.locate}
        title={t.map.myLocation}
        aria-pressed={city === null}
        disabled={my.status === 'loading'}
        onClick={onNearMe}
      >
        <Icon name="locate" size={20} />
        <span>{my.status === 'loading' ? t.map.locating : t.map.myLocation}</span>
      </button>
    </div>
  )
}

// Чому не вдалося визначити місце
export function LocationError({ my }: { my: ReturnType<typeof useMyLocation> }) {
  const { t } = useSettings()
  if (my.status !== 'denied' && my.status !== 'unavailable') return null
  return (
    <p className="error-text" role="alert">
      {t.map[my.status]}
    </p>
  )
}
