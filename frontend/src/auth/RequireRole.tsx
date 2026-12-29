import { Navigate, Outlet, useLocation } from 'react-router'
import type { Role } from '../api'
import { MessagePage } from '../components/MessagePage'
import { Loading } from '../components/DataState'
import { useSettings } from '../settings/SettingsContext'
import { useAuth } from './AuthContext'

// Охоронець сторінок. Не увійшли — веде на вхід, інша роль — показує пояснення.
// Без role пускає всіх, хто увійшов.
// Це лише зручність: справжню перевірку прав на етапі 3 робить сервер
export function RequireRole({ role }: { role?: Role }) {
  const { user, loading } = useAuth()
  const { t } = useSettings()
  const location = useLocation()

  if (loading) return <Loading />
  if (!user) {
    // Запам'ятовуємо адресу, щоб після входу повернутися саме сюди
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (role && user.role !== role) {
    return (
      <MessagePage
        title={t.auth.forbiddenTitle}
        text={`${t.auth.forbiddenText} ${t.roles[role].toLowerCase()}.`}
      />
    )
  }
  return <Outlet />
}
