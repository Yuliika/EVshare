import type { ConnectorStatus as Status } from '../api'
import { useSettings } from '../settings/SettingsContext'

// Колір напису й кружечка перед ним (несправність — порожній кружечок)
const COLOR: Record<Status, string> = {
  free: 'text-ok-text before:border-ok before:bg-ok',
  charging: 'text-link before:border-accent-2 before:bg-accent-2',
  occupied: 'text-danger-text before:border-danger before:bg-danger',
  reserved: 'text-warn-text before:border-warn before:bg-warn',
  closed: 'text-muted before:border-control before:bg-control',
  fault: 'text-muted before:border-danger',
}

// Стан конектора в списку: кружечок і слово
export function ConnectorStatus({ status }: { status: Status }) {
  const { t } = useSettings()
  return (
    <span
      className={`inline-flex items-center gap-2 font-label before:size-2.5 before:rounded-full before:border-2 ${COLOR[status]}`}
    >
      {t.station.status[status]}
    </span>
  )
}
