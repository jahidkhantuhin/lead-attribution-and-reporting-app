import { mountSuspended } from '@nuxt/test-utils/runtime'

// Reuse the real test Nuxt app, including its Pinia, Vuetify, and router plugins.
export const renderNuxt = mountSuspended
