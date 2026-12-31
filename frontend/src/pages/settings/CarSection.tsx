import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthContext'
import { CarFields, chargingInput, chargingOf } from '../../components/CarFields'
import { SaveStatus } from '../../components/SaveStatus'
import { useSettings } from '../../settings/SettingsContext'
import { useSaver } from '../../utils/useSaver'
import styles from './SettingsPage.module.css'

// Водій: конектор авто й найбільша потужність
export function CarSection() {
  const { t } = useSettings()
  const { user } = useAuth()
  const { busy, saved, error, save, clear } = useSaver()
  const [charging, setCharging] = useState(() => chargingOf(user!))

  return (
    <form
      className={`card ${styles.block}`}
      onChange={clear}
      onSubmit={(event) => {
        event.preventDefault()
        save(chargingInput(charging))
      }}
    >
      <CarFields value={charging} onChange={setCharging} />
      <div className="row">
        <button className="button" disabled={busy}>
          {t.common.save}
        </button>
        <SaveStatus saved={saved} error={error} />
      </div>
      <Link className="link" to="/profile">{t.car.more}</Link>
    </form>
  )
}
