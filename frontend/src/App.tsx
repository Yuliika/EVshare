import { Route, Routes } from 'react-router'
import { Layout } from './components/Layout'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { StubPage } from './pages/StubPage'

// Список адрес сайту: яка адреса яку сторінку показує.
// StubPage — тимчасова заглушка, на наступних етапах замінимо її справжніми сторінками
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="map" element={<StubPage page="map" />} />
        <Route path="stations/:stationId" element={<StubPage page="station" />} />
        <Route path="stations/:stationId/booking" element={<StubPage page="booking" />} />
        <Route path="charging/:sessionId" element={<StubPage page="charging" />} />
        <Route path="bookings" element={<StubPage page="bookings" />} />
        <Route path="owner" element={<StubPage page="owner" />} />
        <Route path="admin" element={<StubPage page="admin" />} />
        <Route path="login" element={<StubPage page="login" />} />
        <Route path="profile" element={<StubPage page="profile" />} />
        <Route path="how-it-works" element={<StubPage page="howItWorks" />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
