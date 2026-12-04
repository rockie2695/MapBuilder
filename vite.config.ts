import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // three.js is by far the biggest dependency; keeping it in its own chunk
    // lets the app code invalidate without re-downloading the 3D engine.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules[\\/]three([\\/]|$)/.test(id)) return 'three'
          if (/node_modules[\\/](react|react-dom|scheduler)([\\/]|$)/.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
})
