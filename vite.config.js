import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    // Always serve on the same local address, and open it automatically
    // so the URL never has to be typed (avoids browser autocomplete suggestions).
    host: 'localhost',
    port: 5173,
    strictPort: true,
    open: true,
  },
})
