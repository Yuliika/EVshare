import { Link } from 'react-router'
import { useSettings } from '../settings/SettingsContext'

// Проста сторінка з повідомленням: заголовок, текст і кнопка на головну
export function MessagePage({ title, text }: { title: string; text: string }) {
  const { t } = useSettings()

  return (
    <div className="container page">
      <title>{`EVshare: ${title}`}</title>
      <h1>{title}</h1>
      <p className="muted" style={{ marginBlock: '1rem 2rem' }}>
        {text}
      </p>
      <Link to="/" className="button">
        {t.goHome}
      </Link>
    </div>
  )
}
