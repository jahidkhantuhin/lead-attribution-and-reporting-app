import { useNuxtApp } from '#app'
import { flushPromises } from '@vue/test-utils'
import { AxiosHeaders } from 'axios'
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import PerformancePage from '~/pages/reports/client-overview.vue'
import AttributionPage from '~/pages/reports/lead-details-report.vue'
import PaymentPage from '~/pages/reports/payment-report.vue'
import TrendsPage from '~/pages/reports/statistics.vue'
import { button, field, mockVisualViewport } from '../support/form-controls'
import { renderNuxt } from '../support/render-nuxt'

const dates = 'dates=2026-11-01&dates=2026-11-15'
const paymentPath = '/reports/payment-report?user_id=3&' + dates

function response<T>(data: T) {
  return {
    data: { data },
    status: 200,
    statusText: 'OK',
    headers: {},
    config: { headers: new AxiosHeaders() },
  }
}

beforeAll(mockVisualViewport)
afterEach(() => vi.restoreAllMocks())
afterAll(() => vi.unstubAllGlobals())

it('renders client performance and filters its displayed rows by search', async () => {
  const view = await renderNuxt(PerformancePage, {
    route: '/reports/client-overview?' + dates,
  })
  await flushPromises()
  expect(view.get('table').text()).toContain('Cedar')

  await field(view.element, 'Search clients').setValue('No matching example')
  expect(view.get('table').text()).not.toContain('Cedar')
})

it('uses the attribution URL filters and lets the reader change report tabs', async () => {
  const request = vi.spyOn(useNuxtApp().$api, 'get')
  const view = await renderNuxt(AttributionPage, {
    route: '/reports/lead-details-report?client=1&location_ids=1&' + dates,
  })
  await flushPromises()
  expect(request).toHaveBeenCalledWith('/leads', {
    params: {
      date_start: '2026-11-01',
      date_end: '2026-11-15',
      location_ids: [1],
      client_id: 1,
    },
  })
  expect(view.text()).toContain('Total leads')
  const tabs = view.findAll('[role="tab"]')
  const sources = tabs.find((tab) => tab.text().trim() === 'Channel Breakdown')
  expect(sources).toBeDefined()
  await sources!.trigger('click')
  expect(sources!.attributes('aria-selected')).toBe('true')
})

it('shows an empty payment report for the selected scorer and period', async () => {
  const api = useNuxtApp().$api
  const get = api.get.bind(api)
  const request = vi
    .spyOn(api, 'get')
    .mockImplementation((url, config) =>
      url === '/reports'
        ? Promise.resolve(response({ ratings: [], pay_rate: 20 }))
        : get(url, config),
    )
  const view = await renderNuxt(PaymentPage, { route: paymentPath })
  await flushPromises()

  expect(request).toHaveBeenCalledWith('/reports', {
    params: {
      type: 'payment',
      user_id: 3,
      from: '2026-11-01',
      to: '2026-11-15',
    },
  })
  expect(view.text()).toContain('No results for this period')
  expect(view.text()).not.toContain('Export to Drive')
})

it('uploads the rendered payment report when the export button is pressed', async () => {
  const upload = vi.spyOn(useNuxtApp().$api, 'post')
  const view = await renderNuxt(PaymentPage, { route: paymentPath })
  await flushPromises()
  expect(view.text()).toContain('Payment by client')

  await button(view.element, 'Export to Drive').trigger('click')
  await flushPromises()
  expect(upload).toHaveBeenCalledExactlyOnceWith(
    '/reports/upload',
    expect.any(Object),
  )
  expect(view.text()).toContain('View export')
})

it('passes the monthly categories and lead counts from the response to the chart', async () => {
  const request = vi.spyOn(useNuxtApp().$api, 'get')
  request.mockResolvedValueOnce(
    response({
      '2026-11': [
        {
          month_year: '2026-11',
          lead_type: 'call',
          conversion_status: null,
          total_leads: 12,
        },
        {
          month_year: '2026-11',
          lead_type: 'call',
          conversion_status: 'booked',
          total_leads: 4,
        },
      ],
    }),
  )
  const view = await renderNuxt(TrendsPage, {
    route: '/reports/statistics?' + dates,
    global: { stubs: { WorkspaceChart: true } },
  })
  await flushPromises()
  expect(request).toHaveBeenCalledWith('/reports/data', {
    params: { date_start: '2026-11-01', date_end: '2026-11-15' },
  })
  const chart = view.getComponent({ name: 'WorkspaceChart' })
  expect(chart.props()).toMatchObject({
    type: 'line',
    label: 'Lead activity and call outcomes over time',
    options: { xaxis: { categories: ['2026-11'] } },
    series: expect.arrayContaining([
      { name: 'All Calls', data: [12] },
      expect.objectContaining({ name: 'Booked Calls', data: [4] }),
    ]),
  })
})
