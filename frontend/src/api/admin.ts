// Панель адміністратора
import { get, post } from './client'
import type { AdminOverview, AdminStation, DayStat, Incident } from './types'

// Панель складається з трьох запитів; надсилаємо їх одночасно
export async function getAdminOverview(): Promise<AdminOverview> {
  const [stations, incidents, stats] = await Promise.all([
    get<AdminStation[]>('/admin/stations'),
    get<Incident[]>('/admin/incidents'),
    get<{ userCount: number; days: DayStat[] }>('/admin/stats'),
  ])
  return { stations, incidents, ...stats }
}

// Позначає аварію усуненою: конектор знову працює
export async function resolveIncident(id: number): Promise<void> {
  await post(`/admin/incidents/${id}/resolve`)
}
