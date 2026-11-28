import { AxiosError, type AxiosAdapter } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useSessionStore } from '~/stores/session'

beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('defineNuxtPlugin', (plugin: unknown) => plugin)
  vi.stubGlobal(
    'defineNuxtRouteMiddleware',
    (middleware: unknown) => middleware,
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('auth routing', () => {
  it.each([false, true])(
    'handles authentication state %s in the route guard',
    async (authenticated) => {
      if (authenticated) useSessionStore().setUser({ id: 1 })
      const fetchUser = vi.fn().mockResolvedValue(undefined)
      const navigate = vi.fn()
      vi.stubGlobal('useNuxtApp', () => ({ $auth: { fetchUser } }))
      vi.stubGlobal('navigateTo', navigate)
      const router = createRouter({
        history: createMemoryHistory(),
        routes: [{ path: '/', component: {} }],
      })
      await router.push('/')
      const home = router.currentRoute.value
      const { default: guard } = await import('~/middleware/is-authenticated')
      await guard(home, home)
      expect(navigate.mock.calls).toEqual(
        authenticated ? [] : [[{ path: '/login', query: { redirect: '/' } }]],
      )
      expect(fetchUser).toHaveBeenCalledTimes(authenticated ? 0 : 1)
    },
  )

  it.each([
    [
      '/reports/kpi?client=1',
      [{ path: '/login', query: { redirect: '/reports/kpi?client=1' } }],
    ],
    ['/reports/kpi?redirect=/profile', [{ path: '/login', query: {} }]],
    ['/login', []],
  ])('handles a rejected 401 from %s', async (fullPath, redirects) => {
    const push = vi.fn()
    vi.stubGlobal('useRouter', () => ({
      push,
      currentRoute: { value: { fullPath } },
    }))
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: {
        showcaseMode: false,
        apiBaseUrl: 'https://connected.example.test',
      },
    }))
    const session = useSessionStore()
    session.setUser({ id: 1 })
    const { setupApi } = await import('~/plugins/api.client')
    const { provide } = setupApi()
    const rejected: AxiosAdapter = async (config) => {
      throw new AxiosError('Unauthorized', undefined, config, undefined, {
        config,
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        data: null,
      })
    }
    provide.api.defaults.adapter = rejected
    await expect(provide.api.get('/reports')).rejects.toMatchObject({
      response: { status: 401 },
    })
    expect(push.mock.calls.map(([route]) => route)).toEqual(redirects)
    expect(session.isAuthenticated).toBe(false)
  })
})
