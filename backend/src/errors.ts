// Помилки, зрозумілі сайту: {"code": "slotTaken", "message": "..."}.
// Сайт показує текст за полем code зі своїх словників
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const notFound = () => new AppError(404, 'notFound', 'Запис не знайдено')
export const invalidData = (message = 'Неправильні дані') => new AppError(422, 'invalidData', message)
export const membersOnly = () =>
  new AppError(403, 'membersOnly', 'Тут можуть бронювати лише мешканці або працівники')
export const bookingInactive = () => new AppError(409, 'bookingInactive', 'Бронювання вже не діє')
