import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Налаштування Vite — інструмента, що запускає сайт і збирає його для публікації
export default defineConfig({
  plugins: [react()],
})
