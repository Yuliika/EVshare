import { useState } from 'react'
import { api, type SettingsInput, type User } from '../api'
import { useAuth } from '../auth/AuthContext'
import { useAction } from './useApi'

// Для форм профілю й налаштувань: надсилає зміни, оновлює користувача й пам'ятає,
// чи показувати «Збережено»
export function useSaver() {
  const { setUser } = useAuth()
  const { busy, error, run } = useAction()
  const [saved, setSaved] = useState(false)

  function send(action: () => Promise<User>, after?: () => void) {
    setSaved(false)
    return run(async () => {
      setUser(await action())
      setSaved(true)
      after?.()
    })
  }

  return {
    busy,
    error,
    saved,
    send,
    save: (input: SettingsInput) => send(() => api.updateSettings(input)),
    clear: () => setSaved(false),
  }
}
