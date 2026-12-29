// Єдині двері до даних. Сторінки беруть усе лише звідси:
//   import { api } from '../api'
//   const stations = await api.getStations()
//
// Етап 3: перепишіть функції в auth, stations, bookings, sessions, owner та admin
// на запити fetch до FastAPI. Назви, параметри й відповіді лишіть тими самими —
// тоді сторінки змінювати не доведеться. Файли storage, seed і logic можна буде видалити.
import * as admin from './admin'
import * as auth from './auth'
import * as bookings from './bookings'
import * as owner from './owner'
import * as sessions from './sessions'
import * as stations from './stations'

export const api = { ...auth, ...stations, ...bookings, ...sessions, ...owner, ...admin }

export * from './types'
