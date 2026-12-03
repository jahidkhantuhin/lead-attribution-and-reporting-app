import vuetify from 'vite-plugin-vuetify'

const env = process.env

const legacyApiUrls = {
  development: env.BASE_URL_DEVELOPMENT,
  staging: env.BASE_URL_STAGING,
  production: env.BASE_URL_PRODUCTION,
}

const selectedApiUrl = Object.entries(legacyApiUrls).find(
  ([environment]) => environment === env.NODE_ENV,
)?.[1]
const showcaseMode = env.SHOWCASE_MODE !== 'false'
const recordPlayers = {
  development: 'http://localhost:3000/player',
  staging: 'https://ca-dev.wm4d.com/player',
  production: 'https://ca.wm4d.com/player',
}
const recordingPlayer = Object.entries(recordPlayers).find(
  ([environment]) => environment === env.NODE_ENV,
)?.[1]

export default defineNuxtConfig({
  ssr: false,
  routeRules: {
    '/**': {
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      },
    },
  },
  css: ['~/assets/workspace.css', '~/assets/lead-report.css'],
  vite: { plugins: [vuetify({ autoImport: true })] },
  modules: ['@nuxt/eslint', '@pinia/nuxt'],
  app: {
    head: {
      titleTemplate: '%s - LeadLens',
      link: [{ rel: 'icon', href: '/favicon.png' }],
      htmlAttrs: { lang: 'en' },
    },
  },
  runtimeConfig: {
    inboxMongoUri: '',
    inboxMongoDatabase: '',
    insightsDataMode: 'auto',
    insightsLiveScopeVerified: false,
    aiEnabled: false,
    llmProvider: 'anthropic',
    llmModel: '',
    llmDailyBudgetMicros: 0,
    llmAttemptCeilingMicros: 0,
    llmApiKey: '',
    public: {
      showcaseMode,
      recordingPlayer: showcaseMode ? '' : (recordingPlayer ?? ''),
      apiBaseUrl: showcaseMode
        ? 'https://showcase.example.test'
        : (selectedApiUrl ?? ''),
    },
  },
  typescript: {
    strict: true,
    nodeTsConfig: { compilerOptions: { types: ['node'] } },
  },
})
