/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { roomApiPlugin } from './vite.room-api.ts'
import { aiApiPlugin } from './vite.ai-api.ts'
import { zhihuApiPlugin } from './vite.zhihu-api.ts'

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
  },
  plugins: [roomApiPlugin(), aiApiPlugin(), zhihuApiPlugin(), react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
