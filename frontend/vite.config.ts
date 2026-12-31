import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Налаштування Vite — інструмента, що запускає сайт і збирає його для публікації.
// Плагін Tailwind сам знаходить класи в коді й створює стилі лише для них
export default defineConfig({
  plugins: [react(), tailwindcss()],
})
