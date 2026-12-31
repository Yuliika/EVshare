// Мови сайту. Щоб додати нову:
//   1. скопіюйте locales/en.ts, назвіть файл кодом мови й перекладіть тексти;
//   2. додайте рядок у список LANGUAGES нижче;
//   3. дозвольте цей код на сервері: settingsBody у backend/src/schemas.ts.
import type { Dictionary } from './locales/uk'

export type { Dictionary }

// name — назва мови нею самою; locale — вигляд чисел і дат; rtl — письмо справа наліво.
// Перша мова у списку — за замовчуванням
export const LANGUAGES = {
  uk: { name: 'Українська', locale: 'uk-UA', rtl: false },
  en: { name: 'English', locale: 'en-GB', rtl: false },
  pl: { name: 'Polski', locale: 'pl-PL', rtl: false },
  de: { name: 'Deutsch', locale: 'de-DE', rtl: false },
  fr: { name: 'Français', locale: 'fr-FR', rtl: false },
  es: { name: 'Español', locale: 'es-ES', rtl: false },
  zh: { name: '简体中文', locale: 'zh-CN', rtl: false },
  ar: { name: 'العربية', locale: 'ar-u-nu-latn', rtl: true }, // nu-latn — цифри 0–9
} as const

export type Language = keyof typeof LANGUAGES
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as Language[]

// Vite робить з кожного словника окремий файл: браузер завантажує лише потрібну мову
const files = import.meta.glob<Record<string, Dictionary>>('./locales/*.ts')

export async function loadDictionary(language: Language): Promise<Dictionary> {
  const file = await files[`./locales/${language}.ts`]()
  return file[language]
}
