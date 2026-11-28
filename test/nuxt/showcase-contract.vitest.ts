import axios from 'axios'
import { describe, expect, it } from 'vitest'
import { createServices } from '~/services/api'
import { groupKpiMonths } from '~/services/kpi-report'
import { createShowcaseApi } from '~/showcase/api'
import type { Envelope, RecordId } from '~/types/api'

const period = { date_start: '2026-01-31', date_end: '2026-02-01' }
function client() {
  return axios.create({
    baseURL: 'https://showcase.example.test',
    adapter: createShowcaseApi().adapter,
  })
}

describe('showcase reporting and API contract', () => {
  it('returns the same unwrapped showcase IP for base and absolute URLs', async () => {
    const http = client()
    const url = 'https://api.ipify.org/?format=json'
    expect((await http.get('', { baseURL: url })).data).toEqual({
      ip: '192.0.2.42',
    })
    expect((await http.get(url)).data).toEqual({ ip: '192.0.2.42' })
  })

  it('builds daily KPI rows for both date boundaries and the chosen location', async () => {
    const { data } = await createServices(client()).reports.kpi({
      ...period,
      client_id: 1,
      type: 'daily',
      location_ids: [4],
    })
    expect(data.data).toMatchObject({
      date: period,
      client: { id: 1 },
      locations: [{ id: 4 }],
      summary: [
        { date: '2026-01-31', total_leads: 64, total_booked: 20 },
        { date: '2026-02-01', total_leads: 67, total_booked: 21 },
      ],
    })
    expect(data.data.locations).toHaveLength(1)
  })

  it('groups monthly KPI rows by year and preserves numeric fields', async () => {
    const { data } = await createServices(client()).reports.kpi({
      ...period,
      client_id: 1,
      type: 'monthly',
    })
    expect(groupKpiMonths(data.data.summary)).toMatchObject([
      {
        year: '2026',
        rows: [
          { month: 'January', total_cost: 1280, total_leads: 67 },
          { month: 'February', total_cost: 1310, total_leads: 70 },
        ],
      },
    ])
    expect(groupKpiMonths(undefined)).toEqual([])
  })

  it('filters attribution by client and location without mixing clients', async () => {
    const { data } = await client().get<
      Envelope<{ locations: { location_id: RecordId }[] }>
    >('/leads?location_ids=2,4', {
      params: { ...period, client_id: 1 },
    })
    expect(data.data.locations.map(({ location_id }) => location_id)).toEqual([
      4,
    ])
    expect(data.data.locations[0]).toMatchObject({
      ...period,
      details: {
        calls: [
          {
            call_start: '2026-02-01T15:30:00Z',
            score: { booked_appointment: 'yes' },
          },
        ],
      },
    })
  })

  it('filters and sorts records before paginating in the nested envelope', async () => {
    const { data } = await createServices(client()).clients.list({
      status: 'active',
      sort_by: 'name:desc',
      page: 2,
      limit: 1,
    })
    expect(data.data.result).toMatchObject([{ id: 2 }])
    expect(data.data.pagination).toEqual({
      total: 3,
      current_page: 2,
      per_page: 1,
      last_page: 3,
    })
  })

  it('rejects unknown records with the Axios error response', async () => {
    await expect(
      createServices(client()).clients.byId(9999),
    ).rejects.toMatchObject({
      response: { status: 404, data: { message: 'Showcase record not found' } },
    })
  })
})
