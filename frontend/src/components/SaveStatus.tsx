import type { ErrorCode } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { ErrorText } from './DataState'
import { StatusBadge } from './StatusBadge'

// Результат збереження: «Збережено» або помилка
export function SaveStatus({ saved, error }: { saved: boolean; error: ErrorCode | null }) {
  const { t } = useSettings()
  return (
    <>
      <span role="status">
        {saved && <StatusBadge tone="ok">{t.common.saved}</StatusBadge>}
      </span>
      <ErrorText code={error} />
    </>
  )
}
