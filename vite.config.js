import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react()
    ],
    build: {
      // Set a safer target for older Android WebViews
      target: 'es2020',
      chunkSizeWarningLimit: 1000
    },
    server: {
      port: 3492,
      strictPort: false
    }
  };
})
