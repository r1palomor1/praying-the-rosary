import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config'

// Every test runs in three time zones, because the app stores calendar dates
// and a bug can hide in one zone and lose a prayer in another.
const timeZones = ['America/Chicago', 'Europe/Madrid', 'Asia/Tokyo']

export default defineConfig({
    resolve: { alias: {
        'virtual:pwa-register/react': fileURLToPath(new URL('./src/test/pwaRegister.ts', import.meta.url)),
        // The calendar route takes one language from inside the package. Vercel allows that; here it needs the whole path.
        '@romcal/calendar.general-roman/esm': fileURLToPath(new URL('./node_modules/@romcal/calendar.general-roman/esm', import.meta.url)),
    } },
  test: {
    // Forks, not threads: a worker thread cannot change its own time zone.
    pool: 'forks',
    projects: timeZones.map((TZ) => ({
      extends: true,
      test: {
        name: TZ,
        environment: 'jsdom',
        include: ['src/**/*.test.{ts,tsx}', 'api/**/*.test.js'],
        setupFiles: ['./src/test/setup.ts'],
        env: { TZ },
      },
    })),
  },
})
