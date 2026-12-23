import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: 'apps/web',
  base: '/trgame/',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api/auth/logout': { target: process.env.IDENTITY_URL || 'http://127.0.0.1:8000' },
      '/trgame/api': { target: 'http://127.0.0.1:8120', rewrite: (p) => p.slice(7) },
      '/trgame/socket.io': { target: 'http://127.0.0.1:8120', ws: true, rewrite: (p) => p.slice(7) },
    },
  },
})
