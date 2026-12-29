import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { LocalText } from '../api'
import { LANGUAGE_CODES, LANGUAGES, loadDictionary, type Dictionary, type Language } from '../i18n'

// Доступні теми. Перша — за замовчуванням: auto бере темну чи світлу з налаштувань системи
export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

// Ключі в пам'яті браузера. THEME_KEY має збігатися з index.html
const THEME_KEY = 'evshare-theme-mode'
const LANGUAGE_KEY = 'evshare-language'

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

interface Words {
  language: Language
  t: Dictionary
}

// Словник потрібен ще до першого малювання сторінки, тому main.tsx чекає на цю функцію
export async function loadSavedLanguage(): Promise<Words> {
  const language = load(LANGUAGE_KEY, LANGUAGE_CODES)
  return { language, t: await loadDictionary(language) }
}

interface Settings extends Words {
  theme: Theme
  setTheme: (theme: Theme) => void
  setLanguage: (language: Language) => void
  local: (text: LocalText) => string // назва станції поточною мовою
}

const SettingsContext = createContext<Settings | null>(null)

// Обгортка навколо всього сайту: зберігає тему й мову та роздає їх сторінкам.
// Для тих, хто увійшов, вибір ще й записується на сервер (див. AuthContext і SettingsPage)
export function SettingsProvider({ initial, children }: { initial: Words; children: ReactNode }) {
  const [theme, setTheme] = useState(() => load(THEME_KEY, THEMES))
  const [words, setWords] = useState(initial)
  const wanted = useRef(initial.language)

  // Атрибут data-theme на <html> вмикає потрібний набір кольорів із themes.css
  useEffect(() => {
    save(THEME_KEY, theme)
    const system = matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const light = theme === 'light' || (theme === 'auto' && system.matches)
      document.documentElement.dataset.theme = light ? 'light' : 'dark'
    }
    apply()
    // Система може змінити тему сама, наприклад увечері
    system.addEventListener('change', apply)
    return () => system.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = words.language
    // Арабською пишуть справа наліво: dir перевертає всю сторінку
    document.documentElement.dir = LANGUAGES[words.language].rtl ? 'rtl' : 'ltr'
    save(LANGUAGE_KEY, words.language)
  }, [words.language])

  async function setLanguage(language: Language) {
    wanted.current = language
    try {
      const t = await loadDictionary(language)
      // Поки файл завантажувався, могли вибрати вже іншу мову
      if (wanted.current === language) setWords({ language, t })
    } catch (error) {
      console.error(error) // немає зв'язку: лишаємо попередню мову
    }
  }

  // Станції мають назви українською та латинкою; для решти мов беремо латинку
  const local = (text: LocalText) => (words.language === 'uk' ? text.uk : text.en)

  return (
    <SettingsContext value={{ theme, setTheme, ...words, setLanguage, local }}>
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
