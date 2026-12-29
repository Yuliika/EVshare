import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { uk, type Dictionary } from '../i18n/uk'
import { en } from '../i18n/en'

// Доступні теми й мови. Перша у списку — за замовчуванням
export const THEMES = ['dark', 'light', 'night'] as const
export const LANGUAGES = ['uk', 'en'] as const

export type Theme = (typeof THEMES)[number]
export type Language = (typeof LANGUAGES)[number]

const dictionaries: Record<Language, Dictionary> = { uk, en }

// Читає вибір із пам'яті браузера. Якщо там порожньо або щось чуже — бере перший варіант
function load<T extends string>(key: string, allowed: readonly T[]): T {
  try {
    const saved = localStorage.getItem(key)
    return allowed.find((item) => item === saved) ?? allowed[0]
  } catch {
    return allowed[0]
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Браузер заборонив збереження: вибір діятиме до закриття вкладки
  }
}

interface Settings {
  theme: Theme
  setTheme: (theme: Theme) => void
  language: Language
  setLanguage: (language: Language) => void
  t: Dictionary // написи поточною мовою
}

const SettingsContext = createContext<Settings | null>(null)

// Обгортка навколо всього сайту: зберігає тему й мову та роздає їх сторінкам
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(() => load('evshare-theme', THEMES))
  const [language, setLanguage] = useState(() => load('evshare-language', LANGUAGES))

  // Атрибут data-theme на <html> вмикає потрібний набір кольорів із themes.css
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    save('evshare-theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = language
    save('evshare-language', language)
  }, [language])

  return (
    <SettingsContext value={{ theme, setTheme, language, setLanguage, t: dictionaries[language] }}>
      {children}
    </SettingsContext>
  )
}

// Використання в будь-якому компоненті: const { t, theme } = useSettings()
export function useSettings() {
  const settings = useContext(SettingsContext)
  if (!settings) throw new Error('useSettings працює лише всередині SettingsProvider')
  return settings
}
