import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Situs dilayani di https://cassieorcasey.github.io/csOS/
// Dua halaman: Home (index.html) dan desktop Tools (tools/index.html → /csOS/tools/)
export default defineConfig({
  base: '/csOS/',
  plugins: [react()],
  build: {
    rolldownOptions: {
      input: { main: root('./index.html'), tools: root('./tools/index.html') },
    },
  },
})
