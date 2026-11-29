import { mountSuspended } from '@nuxt/test-utils/runtime'
import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach } from 'vitest'

enableAutoUnmount(afterEach)

// Reuse the real test Nuxt app, including its Pinia, Vuetify, and router plugins.
export const renderNuxt = mountSuspended
