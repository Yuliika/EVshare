import { useSettings } from '../settings/SettingsContext'
import styles from './Battery.module.css'

// Анімована батарея
export function Battery({ percent, charging }: { percent: number; charging: boolean }) {
  const { t } = useSettings()
  const value = Math.floor(percent)

  return (
    <div
      className={styles.battery}
      role="progressbar"
      aria-label={t.charging.battery}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`${styles.fill} ${charging ? styles.charging : ''}`} style={{ width: `${percent}%` }} />
      <div className={styles.value}>
        <span>{value}%</span>
      </div>
    </div>
  )
}
