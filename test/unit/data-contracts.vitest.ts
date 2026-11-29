import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createServices } from '~/services/api'
import { createAuthService } from '~/services/auth'
import { createApiClient } from '~/services/client'
import { createShowcaseApi } from '~/showcase/api'
import { mockServer } from '../support/block-network'

const baseURL = 'https://api.example.test/v1'
const member = { id: 1, first_name: 'Example', last_name: 'Analyst' }
const range = { date_start: '2024-02-01', date_end: '2024-02-29' }

describe.each(['showcase', 'connected'] as const)(
  '%s service contracts',
  (mode) => {
    function setup() {
      const showcase = mode === 'showcase' ? createShowcaseApi() : undefined
      const api = createApiClient({
        baseURL,
        showcaseAdapter: showcase?.adapter,
        accessToken: () => null,
        onUnauthorized: () => {},
      })
      return {
        services: createServices(api),
        auth: createAuthService(api, showcase?.session),
      }
    }

    it('returns a user list with identity fields and numeric pagination', async () => {
      mockServer.use(
        http.get(baseURL + '/users', () =>
          HttpResponse.json({
            data: {
              result: [member],
              pagination: { current_page: 1, per_page: 2, total: 1 },
            },
          }),
        ),
      )
      const { data } = await setup().services.users.list({ page: 1, limit: 2 })
      expect(data.data.pagination).toMatchObject({
        current_page: 1,
        per_page: 2,
        total: expect.any(Number),
      })
      expect(data.data.result.length).toBeGreaterThan(0)
      for (const entry of data.data.result) {
        expect(entry).toMatchObject({
          id: expect.any(Number),
          first_name: expect.any(String),
          last_name: expect.any(String),
        })
      }
    })

    it('returns a daily KPI envelope with dates, location identifiers, and numeric totals', async () => {
      mockServer.use(
        http.get(baseURL + '/clients/1/kpi', () =>
          HttpResponse.json({
            data: {
              date: range,
              client: { id: 1, name: 'Example Client' },
              locations: [{ id: 4, name: 'Example Location' }],
              summary: [
                { date: range.date_start, total_leads: 18, total_booked: 3 },
              ],
            },
          }),
        ),
      )
      const { data } = await setup().services.reports.kpi({
        ...range,
        client_id: 1,
        location_ids: [4],
        type: 'daily',
      })
      expect(data.data).toMatchObject({
        date: range,
        client: { id: 1, name: expect.any(String) },
        locations: [{ id: 4, name: expect.any(String) }],
        summary: expect.arrayContaining([
          expect.objectContaining({
            date: range.date_start,
            total_leads: expect.any(Number),
            total_booked: expect.any(Number),
          }),
        ]),
      })
    })

    it('normalizes a session to a user and scopes', async () => {
      mockServer.use(
        http.get(baseURL + '/user', () =>
          HttpResponse.json({
            data: { data: member, scope: ['view reports'] },
          }),
        ),
      )
      const session = await setup().auth.fetchUser()
      const identity = {
        id: expect.any(Number),
        first_name: expect.any(String),
      }
      expect(session).toMatchObject({
        ...(mode === 'showcase' ? identity : { data: identity }),
        scope: expect.arrayContaining(['view reports']),
      })
    })
  },
)
