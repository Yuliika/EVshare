import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { RequireRole } from './auth/RequireRole'
import { Loading } from './components/DataState'
import { Layout } from './components/Layout'
import { BookingPage } from './pages/BookingPage'
import { BookingsPage } from './pages/BookingsPage'
import { ChargingPage } from './pages/ChargingPage'
import { HomePage } from './pages/HomePage'
import { HowItWorksPage } from './pages/HowItWorksPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProfilePage } from './pages/ProfilePage'
import { PropertyPage } from './pages/PropertyPage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { StationPage } from './pages/StationPage'

// lazy — код сторінки завантажується, лише коли її відкрили.
// Так бібліотека карт не сповільнює головну
const MapPage = lazy(() => import('./pages/MapPage'))
const OwnerPage = lazy(() => import('./pages/OwnerPage'))
const OwnerPropertyPage = lazy(() => import('./pages/OwnerPropertyPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))

// Список адрес сайту: яка адреса яку сторінку показує й кому вона доступна
export function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          {/* Для всіх */}
          <Route index element={<HomePage />} />
          <Route path="map" element={<MapPage />} />
          <Route path="properties/:propertyId" element={<PropertyPage />} />
          <Route path="stations/:stationId" element={<StationPage />} />
          <Route path="how-it-works" element={<HowItWorksPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="settings" element={<SettingsPage />} />

          {/* Для водія */}
          <Route element={<RequireRole role="driver" />}>
            <Route path="stations/:stationId/booking" element={<BookingPage />} />
            <Route path="charging/:bookingId" element={<ChargingPage />} />
            <Route path="bookings" element={<BookingsPage />} />
          </Route>

          {/* Для власника станції */}
          <Route element={<RequireRole role="owner" />}>
            <Route path="owner" element={<OwnerPage />} />
            <Route path="owner/properties/:propertyId" element={<OwnerPropertyPage />} />
          </Route>

          {/* Для адміністратора */}
          <Route element={<RequireRole role="admin" />}>
            <Route path="admin" element={<AdminPage />} />
          </Route>

          {/* Для всіх, хто увійшов */}
          <Route element={<RequireRole />}>
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
