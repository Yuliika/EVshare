// Готує SQL Server: база evshare_db з тестовими даними, логін evshare і порожня
// база evshare_test для автотестів. Запуск: npm run db:setup
//
// Скрипти виконує sqlcmd від імені вашого користувача Windows, бо сам логін evshare
// не має права створювати бази. Запускати можна повторно: наявні дані не зміняться.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')
process.loadEnvFile(path.join(ROOT, 'backend/.env'))
const { DB_SERVER = 'localhost', DB_USER, DB_PASSWORD } = process.env
if (DB_USER !== 'evshare' || !DB_PASSWORD) {
  console.error('У файлі backend/.env мають бути DB_USER=evshare і ваш DB_PASSWORD')
  process.exit(1)
}

const temp = mkdtempSync(path.join(os.tmpdir(), 'evshare-'))

// -E: вхід Windows; -I: правильні лапки; -b: зупинитися на помилці; 65001: UTF-8.
// Пароль передаємо через змінну середовища, щоб його не було видно в команді
function sqlcmd(...args) {
  return execFileSync('sqlcmd', ['-S', DB_SERVER, '-E', '-I', '-b', '-f', '65001', ...args], {
    encoding: 'utf8',
    env: { ...process.env, EVSHARE_PASSWORD: DB_PASSWORD.replaceAll("'", "''") },
  }).trim()
}

// Виконує файл із папки database. Для тестової бази підставляє її назву замість evshare_db
function run(file, database = 'evshare_db') {
  const copy = path.join(temp, file)
  const text = readFileSync(path.join(ROOT, 'database', file), 'utf8')
  writeFileSync(copy, text.replaceAll('evshare_db', database))
  const output = sqlcmd('-i', copy).split('\n').at(-1)
  console.log(`${database}: ${file}. ${output}`)
}

try {
  // upgrade_stage6.sql оновлює базу з попереднього етапу, а в новій нічого не змінює.
  // seed.sql сам перевіряє, чи тестові дані вже є
  run('schema.sql')
  run('upgrade_stage6.sql')
  run('seed.sql')
  run('create_login.sql')

  run('schema.sql', 'evshare_test')
  run('upgrade_stage6.sql', 'evshare_test')
  run('create_login.sql', 'evshare_test')
  console.log('Готово.')
} catch (error) {
  console.error(`${error.stdout ?? ''}${error.stderr ?? ''}` || error.message)
  process.exitCode = 1
} finally {
  rmSync(temp, { recursive: true, force: true })
}
