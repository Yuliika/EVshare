// Час. Усі правила беруть поточний час звідси, тож у тестах його можна «перевести»
import { TIMEZONE } from './config.js'

export const clock = { now: () => new Date() }

export const MINUTE = 60_000
export const addMinutes = (moment: Date, minutes: number) => new Date(moment.getTime() + minutes * MINUTE)

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

// UTC → київський час: день «2027-03-10» і хвилини від півночі
export function toLocal(moment: Date): { day: string; minutes: number } {
  const parts = Object.fromEntries(formatter.formatToParts(moment).map((part) => [part.type, part.value]))
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

// День і хвилини від півночі за Києвом → UTC.
// Повертає null, якщо такої години не існує: навесні годинник перескакує з 3:00 на 4:00
export function fromLocal(day: string, minutes: number): Date | null {
  // Київ випереджає UTC на 3 години влітку й на 2 взимку. Восени одна година
  // повторюється двічі, тоді беремо першу, тобто літню
  for (const offset of [3, 2]) {
    const moment = addMinutes(new Date(`${day}T00:00:00Z`), minutes - offset * 60)
    const local = toLocal(moment)
    if (local.day === day && local.minutes === minutes) return moment
  }
  return null
}

// День тижня: 0 — неділя, 6 — субота
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

export function addDays(day: string, count: number): string {
  return addMinutes(new Date(`${day}T00:00:00Z`), count * 1440).toISOString().slice(0, 10)
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / (1440 * MINUTE))
