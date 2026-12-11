import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
  },
  preview: {
    port: 4173,
    strictPort: true,
    allowedHosts: ['.trycloudflare.com'],
  },
  build: {
    // AppKit + WalletConnect superan el umbral por defecto de 500 kB.
    chunkSizeWarningLimit: 1500,
  },
})
