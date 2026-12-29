import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { api, type Role, type User } from '../api'
import { useSettings } from '../settings/SettingsContext'

// Куди вести користувача одразу після входу
export const HOME_BY_ROLE: Record<Role, string> = {
  driver: '/map',
  owner: '/owner',
  admin: '/admin',
}

interface Auth {
  user: User | null
  loading: boolean // ще з'ясовуємо, чи хтось увійшов
  setUser: (user: User | null) => void
  refreshUser: () => Promise<void> // наприклад, коли змінився баланс
  logout: () => Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

// Пам'ятає, хто увійшов, і повідомляє про це всім сторінкам
export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLanguage, setTheme } = useSettings()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshUser = () => api.getCurrentUser().then(setUser).catch(console.error)

  useEffect(() => {
    refreshUser().finally(() => setLoading(false))
  }, [])

  // Мова й тема користувача «приїжджають» із ним на будь-який пристрій.
  // null: він ще нічого не вибирав, тож лишаємо те, що є в браузері
  useEffect(() => {
    if (user?.language) setLanguage(user.language)
    if (user?.theme) setTheme(user.theme)
  }, [user?.id])

  async function logout() {
    await api.logout()
    // flushSync: оновити екран негайно, щоб після logout() вже можна було змінювати сторінку
    flushSync(() => setUser(null))
  }

  return (
    <AuthContext value={{ user, loading, setUser, refreshUser, logout }}>{children}</AuthContext>
  )
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth працює лише всередині AuthProvider')
  return auth
}
