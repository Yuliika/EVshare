// З'єднання з базою даних SQL Server і маленькі помічники для запитів
import sql from 'mssql'
import { config } from './config.js'

let pool: Promise<sql.ConnectionPool> | null = null

// Набір відкритих з'єднань, спільний для всіх запитів. Відкривається під час першого звернення
export function getPool(): Promise<sql.ConnectionPool> {
  pool ??= new sql.ConnectionPool({
    server: config.DB_SERVER,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    connectionTimeout: 5000,
    pool: { max: 20 },
    options: {
      encrypt: true,
      // Сертифікат локального SQL Server підписано ним самим, тож просимо йому довіряти
      trustServerCertificate: true,
      useUTC: true, // увесь час у базі записано за UTC
    },
  })
    .connect()
    .catch((error) => {
      pool = null // наступний запит спробує з'єднатися знову
      throw error
    })
  return pool
}

export async function closePool() {
  await (await pool)?.close()
  pool = null
}

export type Value = string | number | boolean | Date | null
export type Values = Record<string, Value>

// Транзакція або null: тоді запит виконається окремо, на будь-якому вільному з'єднанні
export type Tx = sql.Transaction | null

// Тип параметра. Час уточнюємо: інакше драйвер округлив би мілісекунди
function typeOf(value: Value) {
  if (value instanceof Date) return sql.DateTime2(3)
  if (typeof value === 'boolean') return sql.Bit
  if (typeof value === 'number') return Number.isInteger(value) ? sql.BigInt : sql.Decimal(18, 6)
  return sql.NVarChar(sql.MAX)
}

// Виконує запит. Значення передаємо окремо від тексту (@id), тож вставити чужий SQL неможливо
export async function query<T>(tx: Tx, text: string, values: Values = {}): Promise<T[]> {
  const request = tx ? new sql.Request(tx) : new sql.Request(await getPool())
  for (const [name, value] of Object.entries(values)) request.input(name, typeOf(value), value)
  return (await request.query<T>(text)).recordset ?? []
}

export async function one<T>(tx: Tx, text: string, values: Values = {}): Promise<T | undefined> {
  return (await query<T>(tx, text, values))[0]
}

type Table =
  | 'users'
  | 'properties'
  | 'property_members'
  | 'charging_stations'
  | 'station_schedules_tariffs'
  | 'bookings'
  | 'charging_sessions'
  | 'meter_values'
  | 'financial_transactions'
  | 'notifications'
  | 'waitlist'
  | 'event_logs'

// Назви таблиць і полів пишемо лише ми самі, від користувача приходять тільки значення
export async function insert(tx: Tx, table: Table, values: Values): Promise<number> {
  const names = Object.keys(values)
  const row = await one<{ id: number }>(
    tx,
    `INSERT INTO ${table} (${names.join(', ')}) OUTPUT INSERTED.id
     VALUES (${names.map((name) => `@${name}`).join(', ')})`,
    values,
  )
  return Number(row!.id)
}

export async function update(tx: Tx, table: Table, id: number, values: Values): Promise<void> {
  const names = Object.keys(values)
  if (!names.length) return
  const list = names.map((name) => `${name} = @${name}`).join(', ')
  await query(tx, `UPDATE ${table} SET ${list} WHERE id = @row_id`, { ...values, row_id: id })
}

// Кілька змін як одне ціле: або збережуться всі, або (якщо сталася помилка) жодна.
// READ COMMITTED: після очікування на замок бачимо вже найсвіжіші бронювання
export async function transaction<T>(work: (tx: sql.Transaction) => Promise<T>): Promise<T> {
  const tx = new sql.Transaction(await getPool())
  await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED)
  try {
    const result = await work(tx)
    await tx.commit()
    return result
  } catch (error) {
    // Якщо база вже сама скасувала транзакцію, rollback теж дасть помилку: головна важливіша
    await tx.rollback().catch(() => {})
    throw error
  }
}

// Читає рядок і «замикає» його: інші запити зачекають, доки ми закінчимо.
//
// UPDLOCK: замок для зміни, одночасно його тримає лише хтось один.
// HOLDLOCK: тримати замок до кінця транзакції, а не до кінця читання.
// Без цього двоє водіїв могли б одночасно зайняти один слот.
//
// Щоб запити не заблокували один одного, замикаємо завжди в такому порядку:
// користувач → станція → бронювання → зарядка → черга.
export async function lock<T>(tx: sql.Transaction, table: Table, id: number): Promise<T | undefined> {
  return one<T>(tx, `SELECT * FROM ${table} WITH (UPDLOCK, HOLDLOCK) WHERE id = @id`, { id })
}

const CONNECTION_ERRORS = ['ELOGIN', 'ESOCKET', 'ETIMEOUT', 'ECONNCLOSED', 'ECONNRESET', 'ENOTOPEN', 'EINSTLOOKUP']

// База зупинена, не впустила або зв'язок обірвався
export const isConnectionError = (error: unknown) =>
  error instanceof sql.ConnectionError ||
  (error instanceof Error && CONNECTION_ERRORS.includes((error as sql.MSSQLError).code))

// Такий запис уже є (порушено UNIQUE)
export const isDuplicate = (error: unknown) =>
  error instanceof sql.RequestError && (error.number === 2627 || error.number === 2601)
