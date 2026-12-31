// Запуск сервера
import { app } from './app.js'
import { config } from './config.js'
import { closePool, getPool } from './db.js'
import { startScheduler } from './scheduler.js'

const server = app.listen(config.PORT, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Не вдалося зайняти порт ${config.PORT}: ${error.message}. Можливо, сервер уже запущено.`)
    process.exit(1)
  }
  console.log(`Сервер EVshare: http://127.0.0.1:${config.PORT}`)
})

// Одразу перевіряємо базу, щоб про помилку в .env стало відомо відразу
getPool().then(
  () => console.log(`База ${config.DB_NAME}: з'єднання є`),
  (error) => console.error('База даних не відповідає:', error.message),
)

const scheduler = startScheduler()

// Ctrl+C: дочікуємося відповідей, закриваємо базу й виходимо
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    scheduler.stop()
    server.close(async () => {
      await closePool().catch(() => {})
      process.exit(0)
    })
    server.closeIdleConnections()
  })
}
