import { LANGUAGES, type Language } from '../i18n'

// День за місцевим часом у вигляді "2027-01-15"
export function toDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// Найближчі дні, починаючи з сьогодні
export function nextDays(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date()
    date.setHours(12, 0, 0, 0) // полудень, щоб перехід на літній час не збив дату
    date.setDate(date.getDate() + index)
    return date
  })
}

// Дні тижня з понеділка. Число — як у JavaScript: 0 означає неділю
export const WEEK = [1, 2, 3, 4, 5, 6, 0]

// Назва дня тижня вибраною мовою: 1 → «пн» або «понеділок»
export function weekdayName(
  day: number,
  language: Language,
  weekday: 'short' | 'long' = 'short',
) {
  // 1 січня 2023 року була неділя, тож від неї відлічуємо
  return new Date(2023, 0, 1 + day).toLocaleString(LANGUAGES[language].locale, { weekday })
}
