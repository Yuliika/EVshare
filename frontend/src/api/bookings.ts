// Бронювання водія
import { get, post } from './client'
import { ApiError, type Booking, type BookingStatus } from './types'

// Сервер має ще статус cancelled і пише no_show, а сторінки знають лише noShow.
// Тому тут перекладаємо відповідь сервера на мову сторінок
type ServerBooking = Omit<Booking, 'status'> & {
  status: Exclude<BookingStatus, 'noShow'> | 'no_show' | 'cancelled'
}

// null — бронювання скасовано: на сайті його не показуємо
function toBooking({ status, ...booking }: ServerBooking): Booking | null {
  if (status === 'cancelled') return null
  return { ...booking, status: status === 'no_show' ? 'noShow' : status }
}

function toActiveBooking(response: ServerBooking): Booking {
  const booking = toBooking(response)
  if (!booking) throw new ApiError('notFound')
  return booking
}

export async function getMyBookings(): Promise<Booking[]> {
  const list = await get<ServerBooking[]>('/bookings/my')
  return list.map(toBooking).filter((booking) => booking !== null)
}

export async function getBooking(id: number): Promise<Booking> {
  return toActiveBooking(await get(`/bookings/${id}`))
}

// Крок 1: притримати слот на 5 хвилин
export async function holdSlot(
  stationId: number,
  connectorId: number,
  start: string,
): Promise<Booking> {
  return toActiveBooking(await post('/bookings', { stationId, connectorId, start }))
}

// Крок 2: підтвердити, поки не минуло 5 хвилин
export async function confirmBooking(id: number): Promise<Booking> {
  return toActiveBooking(await post(`/bookings/${id}/confirm`))
}

export async function cancelBooking(id: number): Promise<void> {
  await post(`/bookings/${id}/cancel`)
}
