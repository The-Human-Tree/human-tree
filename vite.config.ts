import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/.pg/**', '**/data/**', '**/.cache/**'] }, proxy: Object.fromEntries(['/api', '/mcp', '/openapi.json'].map(p => [p, `http://localhost:${process.env.API_PORT ?? 5181}`])) },
})
