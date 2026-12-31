import { LANGUAGES } from '../i18n'
import { useSettings } from '../settings/SettingsContext'

// Числа, гроші й дати у звичному для вибраної мови вигляді
export function useFormat() {
  const { language, t } = useSettings()
  const { locale } = LANGUAGES[language]

  const number = (value: number, digits = 0) =>
    value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const date = (value: string | Date, options: Intl.DateTimeFormatOptions) =>
    new Date(value).toLocaleString(locale, options)

  return {
    number,
    price: (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 }),
    money: (value: number) => `${number(value, 2)} ₴`,
    // До кілометра показуємо метри, з точністю до 50
    distance: (km: number) =>
      km < 1
        ? `${number(Math.max(50, Math.round(km * 20) * 50))} ${t.map.m}`
        : `${number(km, km < 10 ? 1 : 0)} ${t.map.km}`,
    energy: (value: number) => `${number(value, 2)} ${t.station.kwh}`,
    time: (value: string) => date(value, { hour: '2-digit', minute: '2-digit' }),
    day: (value: string | Date) => date(value, { day: 'numeric', month: 'short' }),
    weekday: (value: Date) => date(value, { weekday: 'short' }),
    dateTime: (value: string) =>
      date(value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  }
}
