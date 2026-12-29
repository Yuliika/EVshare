import { MessagePage } from '../components/MessagePage'
import type { Dictionary } from '../i18n/uk'
import { useSettings } from '../settings/SettingsContext'

// Тимчасова заглушка для сторінок, які зробимо на наступних етапах
export function StubPage({ page }: { page: keyof Dictionary['pages'] }) {
  const { t } = useSettings()
  return <MessagePage title={t.pages[page]} text={t.stub.text} />
}
