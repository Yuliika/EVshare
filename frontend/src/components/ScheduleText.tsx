import type { Schedule } from '../api'
import { useSettings } from '../settings/SettingsContext'
import { weekdayName, WEEK } from '../utils/date'

// Графік словами: «Щодня, 08:00–22:00» або «пн, вт, ср, 08:00–20:00»
export function ScheduleText({ schedule }: { schedule: Schedule }) {
  const { t, language } = useSettings()
  const { days, open, close } = schedule
  const allDay = open === '00:00' && close === '24:00'

  const dayText =
    days.length === 7
      ? t.stationPage.everyDay
      : WEEK.filter((day) => days.includes(day))
          .map((day) => weekdayName(day, language))
          .join(', ')
  return (
    <>
      {dayText}, {allDay ? t.stationPage.allDay.toLowerCase() : `${open}–${close}`}
    </>
  )
}
