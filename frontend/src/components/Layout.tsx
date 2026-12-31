import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Footer } from './Footer'
import { Header } from './Header'
import { Notifications } from './Notifications'

// Спільний каркас: шапка, вміст поточної сторінки (Outlet) і підвал
export function Layout() {
  const { pathname } = useLocation()

  // Після переходу на іншу сторінку починаємо згори
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <>
      <Header key={pathname} /* key закриває мобільне меню після переходу */ />
      <main
        id="content"
        tabIndex={-1}
        style={{ minHeight: pathname === '/map' ? 0 : '65vh', outline: 'none' }}
      >
        <Outlet />
      </main>
      {/* Мапа займає весь екран, підвал там зайвий */}
      {pathname !== '/map' && <Footer />}
      <Notifications />
    </>
  )
}
