import { AMENITIES } from '../../api'
import { useAuth } from '../../auth/AuthContext'
import { SaveStatus } from '../../components/SaveStatus'
import { Switch } from '../../components/Switch'
import { useSettings } from '../../settings/SettingsContext'
import { useSaver } from '../../utils/useSaver'
import styles from './SettingsPage.module.css'

// Водій: з якими фільтрами відкривати карту
export function FiltersSection() {
  const { t } = useSettings()
  const { user } = useAuth()
  const { busy, saved, error, save } = useSaver()
  if (!user) return null

  return (
    <div className={`card ${styles.block}`}>
      <p className="muted">{t.amenities.hint}</p>
      <div>
        {AMENITIES.map((item) => (
          <Switch
            key={item}
            label={t.amenities[item]}
            checked={user.defaultFilters[item]}
            disabled={busy}
            onChange={(on) => save({ defaultFilters: { ...user.defaultFilters, [item]: on } })}
          />
        ))}
      </div>
      <SaveStatus saved={saved} error={error} />
    </div>
  )
}
