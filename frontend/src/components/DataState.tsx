import type { ErrorCode } from '../api'
import { useSettings } from '../settings/SettingsContext'

export function Loading() {
  const { t } = useSettings()
  return <p className="content-width py-page text-muted">{t.common.loading}</p>
}

// Рядок із помилкою під кнопкою або формою
export function ErrorText({ code }: { code: ErrorCode | null }) {
  const { t } = useSettings()
  return code && <p className="font-label text-danger-text" role="alert">{t.errors[code]}</p>
}

interface Props {
  loading: boolean
  error: ErrorCode | null
  onRetry: () => void
}

// Показує «завантажуємо» або помилку з кнопкою повтору. Коли дані є — нічого
export function DataState({ loading, error, onRetry }: Props) {
  const { t } = useSettings()
  if (error) {
    return (
      <div className="grid justify-items-start gap-4">
        <ErrorText code={error} />
        <button type="button" className="button button--outline" onClick={onRetry}>
          {t.common.retry}
        </button>
      </div>
    )
  }
  return loading ? <p className="text-muted">{t.common.loading}</p> : null
}
