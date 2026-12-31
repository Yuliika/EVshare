import type { City } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { CITY_CODES } from '../utils/cities'
import type { useMyLocation } from '../utils/useMyLocation'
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
    <div className="flex min-w-0 gap-2.5 xs:flex-wrap">
      <label className="inline-flex min-h-11.5 min-w-0 items-center gap-2 rounded-xl border border-control bg-card ps-3.5 pe-1.5 font-semibold text-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-link [&_svg]:text-link">
        <Icon name="pin" size={20} />
        <span className="sr-only">{t.stationForm.city}</span>
        <select
          className="min-h-11 min-w-0 cursor-pointer bg-card font-semibold outline-none"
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
        className="inline-flex min-h-11.5 cursor-pointer items-center justify-center gap-2 rounded-xl border border-control bg-card font-semibold text-ink enabled:hover:bg-line disabled:cursor-progress aria-pressed:border-link aria-pressed:ring-1 aria-pressed:ring-link max-xs:w-11.5 max-xs:flex-none max-xs:disabled:animate-locating xs:px-3.5 [&_svg]:text-link"
        title={t.map.myLocation}
        aria-pressed={city === null}
        disabled={my.status === 'loading'}
        onClick={onNearMe}
      >
        <Icon name="locate" size={20} />
        <span className="max-xs:sr-only">{my.status === 'loading' ? t.map.locating : t.map.myLocation}</span>
      </button>
    </div>
  )
}

// Чому не вдалося визначити місце
export function LocationError({ my }: { my: ReturnType<typeof useMyLocation> }) {
  const { t } = useSettings()
  if (my.status !== 'denied' && my.status !== 'unavailable') return null
  return (
    <p className="font-label text-danger-text" role="alert">
      {t.map[my.status]}
    </p>
  )
}
