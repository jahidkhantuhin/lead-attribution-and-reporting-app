import { useNuxtApp, useRouter } from '#app'
import { AxiosError, AxiosHeaders } from 'axios'
import { expect, it, vi } from 'vitest'
import { useSessionStore } from '~/stores/session'

it('sends an anonymous visitor to login with the requested report URL', async () => {
  const session = useSessionStore(useNuxtApp().$pinia)
  const original = session.user
  const router = useRouter()
  const headers = new AxiosHeaders()
  const fetchUser = vi.spyOn(useNuxtApp().$auth, 'fetchUser').mockRejectedValue(
    new AxiosError(
      'Synthetic unauthorized response',
      undefined,
      undefined,
      undefined,
      {
        status: 401,
        statusText: 'Unauthorized',
        data: {},
        headers,
        config: { headers },
      },
    ),
  )
  const report = '/reports/kpi?client_id=1&location_ids=1'
  try {
    await router.push('/login')
    session.clear()
    await router.push(report)
    expect(fetchUser).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.path).toBe('/login')
    expect(router.currentRoute.value.query.redirect).toBe(report)
  } finally {
    fetchUser.mockRestore()
    if (original) session.setUser(original)
  }
})
