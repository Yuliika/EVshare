import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/onest'
import './styles/themes.css'
import './styles/global.css'
import { SettingsProvider } from './settings/SettingsContext'
import { AuthProvider } from './auth/AuthContext'
import { App } from './App'

// Точка входу: вставляє сайт у <div id="root"> з index.html
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </SettingsProvider>
  </StrictMode>,
)
