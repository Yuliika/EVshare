import { MessagePage } from '../components/MessagePage'
import { useSettings } from '../settings/SettingsContext'

// Сторінка 404: показується, коли такої адреси на сайті немає
export function NotFoundPage() {
  const { t } = useSettings()
  return <MessagePage title={`404. ${t.pages.notFound}`} text={t.notFound.text} />
}
