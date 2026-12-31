// Планувальник: сам, без запитів від сайту, стежить за часом
import cron from 'node-cron'
import { recordActiveSessions } from './charging.js'
import { clock } from './clock.js'
import { markNoShows, releaseExpiredHolds } from './rules.js'
import { processWaitlist } from './waitlist.js'

// Черга — остання: попередні завдання могли щойно звільнити місця
const JOBS = [releaseExpiredHolds, markNoShows, recordActiveSessions, processWaitlist]

// Один прохід. Якщо одне завдання впало, решта все одно виконається
async function tick() {
  for (const job of JOBS) {
    try {
      await job(clock.now())
    } catch (error) {
      // Наприклад, SQL Server тимчасово зупинено: спробуємо через кілька секунд
      console.error(`Планувальник, ${job.name}:`, error instanceof Error ? error.message : error)
    }
  }
}

// Кожні 5 секунд. noOverlap: новий прохід не почнеться, доки не закінчився попередній
export const startScheduler = () => cron.schedule('*/5 * * * * *', tick, { noOverlap: true })
