import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './test/e2e',
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL,
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      'npm run build -- --dotenv .env.example && node .output/server/index.mjs',
    timeout: 120_000,
    env: {
      SHOWCASE_MODE: 'true',
      NUXT_DEVTOOLS_ENABLED: 'false',
      NUXT_IGNORE_UPDATE_CHECK: '1',
      NUXT_TELEMETRY_DISABLED: '1',
      NUXT_PUBLIC_SHOWCASE_MODE: 'true',
      NUXT_PUBLIC_API_BASE_URL: 'https://showcase.example.test',
      NUXT_PUBLIC_RECORDING_PLAYER: '',
      NUXT_AI_ENABLED: 'false',
      NITRO_HOST: '127.0.0.1',
      NITRO_PORT: '4173',
    },
    url: baseURL + '/healthz',
    reuseExistingServer: false,
  },
})
