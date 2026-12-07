import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
<<<<<<< HEAD
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
=======
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
<<<<<<< HEAD
      },
      '/openapi.json': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1600,
  },
=======
        secure: false,
      },
    },
  },
>>>>>>> f596bdf79fd8cf3e01d4fad869e44f4c64a5f896
})
