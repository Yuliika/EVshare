import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    fileParallelism: false, // база одна на всіх, тож файли з тестами йдуть по черзі
    testTimeout: 20_000,
    // Ці значення важливіші за файл .env. Логін і пароль бази беруться з .env
    env: {
      DB_NAME: process.env.TEST_DB ?? 'evshare_test',
      JWT_SECRET: 'test-secret-' + 'x'.repeat(32),
      ALLOW_ADMIN_REGISTRATION: 'false',
      CHARGING_SPEED: '60',
      IDLE_MAX_MINUTES: '60',
      UPLOAD_DIR: mkdtempSync(path.join(os.tmpdir(), 'evshare-test-')), // не чіпаємо справжні аватарки
    },
  },
})
