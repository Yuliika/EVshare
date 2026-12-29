import type { DayHours } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { weekdayName, WEEK } from '../utils/date'

// Графік словами. Дні з однаковими годинами об'єднуємо:
// «Щодня, 08:00–22:00» або «пн, вт, ср, 08:00–20:00» і нижче «сб, 10:00–16:00»
export function ScheduleText({ hours }: { hours: DayHours[] }) {
  const { t, language } = useSettings()

  const groups = new Map<string, number[]>() // години → дні
  for (const day of WEEK) {
    const item = hours.find((one) => one.day === day)
    if (!item) continue
    const allDay = item.open === '00:00' && item.close === '24:00'
    const time = allDay ? t.stationPage.allDayShort : `${item.open}–${item.close}`
    groups.set(time, [...(groups.get(time) ?? []), day])
  }

  return [...groups].map(([time, days]) => (
    <span key={time} style={{ display: 'block' }}>
      {days.length === 7
        ? t.stationPage.everyDay
        : days.map((day) => weekdayName(day, language)).join(', ')}
      , {time}
    </span>
  ))
}
