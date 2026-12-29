// Єдині двері до даних. Сторінки беруть усе лише звідси:
//   import { api } from '../api'
//   const stations = await api.getStations()
// Самі дані надсилає сервер FastAPI (папка backend), запити до нього — у client.ts
import * as admin from './admin'
import * as auth from './auth'
import * as bookings from './bookings'
import * as owner from './owner'
import * as sessions from './sessions'
import * as stations from './stations'

export const api = { ...auth, ...stations, ...bookings, ...sessions, ...owner, ...admin }

export * from './types'
