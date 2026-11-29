import { defineVitestProject } from '@nuxt/test-utils/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [vue()],
        resolve: {
          alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) },
        },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['test/unit/**/*.vitest.ts'],
          setupFiles: ['./test/support/block-network.ts'],
        },
      },
      await defineVitestProject({
        test: {
          name: 'nuxt',
          environment: 'nuxt',
          server: { deps: { inline: ['vuetify'] } },
          include: ['test/nuxt/**/*.vitest.ts'],
          setupFiles: ['./test/support/block-network.ts'],
          environmentOptions: {
            nuxt: {
              domEnvironment: 'happy-dom',
              dotenv: { fileName: '.env.example' },
              overrides: {
                telemetry: false,
                runtimeConfig: {
                  public: {
                    showcaseMode: true,
                    apiBaseUrl: 'https://showcase.example.test',
                    recordingPlayer: '',
                  },
                },
              },
            },
          },
        },
      }),
    ],
    coverage: {
      provider: 'v8',
      include: ['app/components/**/*.vue', 'app/pages/**/*.vue'],
    },
  },
})
