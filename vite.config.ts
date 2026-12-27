import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/.pg/**', '**/data/**', '**/.cache/**'] }, proxy: { '/api': `http://localhost:${process.env.API_PORT ?? 5181}` } },
})
