import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  server: {
    port: 9023
  },
  resolve: {
    alias: {
      '@bytedesk/web': path.resolve(import.meta.dirname, '../../src')
    }
  }
}) 