// Виконується перед кожним файлом із тестами
import { afterAll, beforeEach } from 'vitest'
import { config } from '../src/config.js'
import { closePool } from '../src/db.js'
import { resetData, resetTime, server } from './helpers.js'

// Тести стирають усі дані, тому справжню базу вони чіпати не повинні
if (!config.DB_NAME.includes('test')) throw new Error('Назва бази для тестів має містити «test»')

beforeEach(async () => {
  resetTime()
  await resetData()
})
afterAll(async () => {
  server.close()
  await closePool()
})
