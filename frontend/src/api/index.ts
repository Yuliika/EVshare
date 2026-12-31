// Єдині двері до даних. Сторінки беруть усе лише звідси:
//   import { api } from '../api'
//   const stations = await api.getStations()
// Самі дані надсилає сервер на Node.js (папка backend), запити до нього — у client.ts
import * as account from './account'
import * as admin from './admin'
import * as auth from './auth'
import * as bookings from './bookings'
import * as owner from './owner'
import * as payments from './payments'
import * as properties from './properties'
import * as sessions from './sessions'
import * as stations from './stations'
import * as waitlist from './waitlist'

export const api = {
  ...auth,
  ...account,
  ...payments,
  ...properties,
  ...stations,
  ...waitlist,
  ...bookings,
  ...sessions,
  ...owner,
  ...admin,
}
export { fileUrl } from './client'

export * from './types'
