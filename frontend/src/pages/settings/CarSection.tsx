import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthContext'
import { CarFields, chargingInput, chargingOf } from '../../components/CarFields'
import { SaveStatus } from '../../components/SaveStatus'
import { useSettings } from '../../settings/SettingsContext'
import { useSaver } from '../../utils/useSaver'

// Водій: конектор авто й найбільша потужність
export function CarSection() {
  const { t } = useSettings()
  const { user } = useAuth()
  const { busy, saved, error, save, clear } = useSaver()
  const [charging, setCharging] = useState(() => chargingOf(user!))

  return (
    <form
      className="panel"
      onChange={clear}
      onSubmit={(event) => {
        event.preventDefault()
        save(chargingInput(charging))
      }}
    >
      <CarFields value={charging} onChange={setCharging} />
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <button className="button" disabled={busy}>
          {t.common.save}
        </button>
        <SaveStatus saved={saved} error={error} />
      </div>
      <Link className="link" to="/profile">{t.car.more}</Link>
    </form>
  )
}
