import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // A new version waits until the app says it may start: see src/pwa/useAppUpdate.ts
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'Praying the Rosary',
        short_name: 'Rosary',
        description: 'Daily Catholic Rosary prayer guide with mysteries, reflections, and audio',
        theme_color: '#5B21B6',
        background_color: '#0F172A',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,woff2}'],
        // 11 MB. A book is kept on the device when it is first needed: see src/services/bibleText.ts
        // The words of the English voices come with the voice: see src/voices/offlineVoices.ts
        globIgnores: ['**/node_modules/**/*', 'bible/v1/*/???.json', 'voices/v1/english.json'],
        // An address of the server, such as /api/health, shows its answer and not the app
        navigateFallbackDenylist: [/^\/api\//]
      }
    })
  ],
  resolve: {
    alias: {
      '@': '/src'
    }
  }
})
