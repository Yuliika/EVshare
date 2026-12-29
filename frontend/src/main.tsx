import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource-variable/onest'
import './styles/themes.css'
import './styles/global.css'
import { loadSavedLanguage, SettingsProvider } from './settings/SettingsContext'
import { AuthProvider } from './auth/AuthContext'
import { App } from './App'

// Точка входу: завантажує словник і вставляє сайт у <div id="root"> з index.html
const words = await loadSavedLanguage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider initial={words}>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </SettingsProvider>
  </StrictMode>,
)
