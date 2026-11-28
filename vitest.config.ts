import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '~': fileURLToPath(new URL('./app', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['test/nuxt/**/*.vitest.ts'],
    coverage: {
      provider: 'v8',
      include: ['app/components/**/*.vue', 'app/pages/**/*.vue'],
    },
  },
})
