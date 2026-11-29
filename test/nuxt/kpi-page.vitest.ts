import { useNuxtApp, useRouter } from '#app'
import { flushPromises } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import KpiPage from '~/pages/reports/kpi.vue'
import { useSessionStore } from '~/stores/session'
import { button, field } from '../support/form-controls'
import { renderNuxt } from '../support/render-nuxt'

const from = '2026-11-01'
const to = '2026-11-15'
const path = `/reports/kpi?client_id=1&location_ids=1&dates=${from}&dates=${to}&type=daily`

afterEach(() => {
  vi.restoreAllMocks()
})

it('renders a loading state while fetching the routed report, then displays its table', async () => {
  const { reports } = useNuxtApp().$services
  const original = reports.kpi
  let release!: () => void
  const pending = new Promise<void>((resolve) => (release = resolve))
  const request = vi
    .spyOn(reports, 'kpi')
    .mockImplementation(async (filters) => {
      await pending
      return original(filters)
    })
  const view = await renderNuxt(KpiPage, { route: path })
  try {
    expect(
      view.find('[role="status"][aria-label="Loading location KPIs"]').exists(),
    ).toBe(true)
    expect(request).toHaveBeenCalledWith({
      client_id: 1,
      location_ids: [1],
      date_start: from,
      date_end: to,
      type: 'daily',
    })
  } finally {
    release()
    await flushPromises()
  }
  expect(view.text()).toContain('Cedar Downtown')
  expect(view.get('table').text()).toContain('Date')
})

it('applies a date edit to both the route and the request', async () => {
  const request = vi.spyOn(useNuxtApp().$services.reports, 'kpi')
  const view = await renderNuxt(KpiPage, { route: path })
  await flushPromises()
  request.mockClear()

  await field(view.element, 'End date').setValue('2026-11-20')
  await button(view.element, 'Apply filters').trigger('click')
  await vi.waitFor(() =>
    expect(useRouter().currentRoute.value.query.dates).toEqual([
      from,
      '2026-11-20',
    ]),
  )
  expect(request).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ date_start: from, date_end: '2026-11-20' }),
  )
})

it('lets the user retry after a request failure', async () => {
  const request = vi.spyOn(useNuxtApp().$services.reports, 'kpi')
  request.mockRejectedValueOnce(new Error('Synthetic report failure'))
  const view = await renderNuxt(KpiPage, { route: path })
  await flushPromises()
  expect(view.text()).toContain('Report unavailable')

  await button(view.element, 'Apply filters').trigger('click')
  await flushPromises()
  expect(request).toHaveBeenCalledTimes(2)
  expect(view.find('table').exists()).toBe(true)
})

it('hides report data and skips the request for a VPN-only session', async () => {
  const session = useSessionStore()
  const original = session.user
  session.setUser({ id: 301, scope: ['vpn access'] })
  const request = vi.spyOn(useNuxtApp().$services.reports, 'kpi')
  const view = await renderNuxt(KpiPage, { route: path })
  try {
    await flushPromises()
    expect(view.text()).toContain('You are not authorized to view this report.')
    expect(view.find('table').exists()).toBe(false)
    expect(request).not.toHaveBeenCalled()
  } finally {
    if (original) session.setUser(original)
    else session.clear()
  }
})
