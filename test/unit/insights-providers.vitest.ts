import { delay, http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type {
  LeadDataProvider,
  ProviderResult,
} from '../../server/insights/domain'
import { answerMetric } from '../../server/insights/ask'
import { getFindings } from '../../server/insights/findings-service'
import { collectInbox, createMemoryInbox } from '../../server/insights/inbox'
import {
  createConfiguredLeadDataProvider,
  createFixtureProvider,
  createLiveApiProvider,
} from '../../server/insights/providers'
import { mockServer } from '../support/block-network'

const base = 'https://api.example.test/v1'
const token = 'synthetic-token'
const query = {
  clientId: '1',
  locationId: '1',
  startDate: '2026-11-01',
  endDate: '2026-11-01',
}
const period = { date_start: query.startDate, date_end: query.endDate }
const row = {
  date: query.startDate,
  total_leads: 64,
  total_booked: 20,
  total_not_booked: 7,
  total_missed: 3,
  total_not_scored: 2,
}

const envelope = (data: unknown) => HttpResponse.json({ data })
const listing = (ids: number[], current_page = 1, total = ids.length) =>
  envelope({
    result: ids.map((id) => ({ id, ignored: 'extra directory field' })),
    pagination: { current_page, total },
  })

function useLiveMocks() {
  mockServer.use(
    http.get(base + '/user', ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer ' + token)
      expect(new URL(request.url).search).toBe('?noswal')
      return envelope({
        data: { id: 1, role: [{ name: 'super admin' }] },
        scope: ['view reports'],
      })
    }),
    http.get(base + '/clients', () => listing([1])),
    http.get(base + '/clients/1/locations', () => listing([1, 4])),
    http.get(base + '/clients/1/kpi', ({ request }) => {
      const filters = new URL(request.url).searchParams
      expect(filters.getAll('location_ids[]')).toEqual(['1'])
      expect(filters.get('date_start')).toBe(query.startDate)
      expect(filters.get('date_end')).toBe(query.endDate)
      expect(filters.get('type')).toBe('daily')
      return kpiReply([row])
    }),
    http.get(base + '/leads', () =>
      envelope({
        id: 1,
        cache: { created_at: '2026-11-01T10:30:00-05:00' },
        locations: [
          {
            location: { id: 1 },
            ...period,
            details: {
              calls: [
                {
                  id: 1,
                  call_start: '2026-11-01T10:30:00-05:00',
                  score: { booked_appointment: 'yes' },
                  lead: { email: 'synthetic@example.test' },
                },
              ],
              chats: [],
              emails: [],
              facebook_leads: [],
            },
          },
        ],
      }),
    ),
  )
}

function kpiReply(
  summary: unknown,
  locations = [{ id: 1, name: 'Example location' }],
) {
  return envelope({
    date: period,
    client: { id: 1, name: 'Example client' },
    locations,
    summary,
  })
}

function unwrap<T>(result: ProviderResult<T>): T {
  if (!result.ok)
    throw new Error('Unexpected provider failure: ' + result.reason)
  return result.value
}

async function readReport(provider: LeadDataProvider) {
  return provider.readReport(
    unwrap(await provider.authenticate(token, query)),
    query,
  )
}

describe.each(['fixture', 'live'] as const)(
  '%s insight provider contract',
  (mode) => {
    function setup() {
      if (mode === 'fixture') return createFixtureProvider()
      useLiveMocks()
      return createLiveApiProvider(base)
    }

    it('normalizes scoped identity, daily counts and lead timestamps without contact data', async () => {
      const provider = setup()
      const context = unwrap(await provider.authenticate(token, query))
      expect(context).toEqual({
        userId: '1',
        roles: ['super admin'],
        clientIds: ['1'],
        locationIds: ['1'],
      })
      const report = unwrap(await provider.readReport(context, query))
      expect(report).toMatchObject({
        client: { id: '1', timeZone: mode === 'fixture' ? 'UTC' : null },
        location: { id: '1', clientId: '1' },
        period: { startDate: query.startDate, endDate: query.endDate },
        daily: [
          {
            date: query.startDate,
            leads: 64,
            booked: 20,
            notBooked: 7,
            missed: 3,
            unscored: 2,
          },
        ],
        leads: expect.arrayContaining([
          {
            kind: 'call',
            sourceRecordId: '1',
            occurredAt: '2026-11-01T15:30:00.000Z',
            booking: { status: 'booked' },
          },
        ]),
        capabilities: {
          leadVolume: true,
          bookings: true,
          missedCalls: true,
          scores: true,
          spend: false,
          uniqueLeads: false,
        },
        spend: null,
        synthetic: mode === 'fixture',
      })
      expect(JSON.stringify(report.leads)).not.toMatch(
        /@example\.test|caller_number|message|comment|transcript/,
      )
    })

    it('computes the comparison or returns a limited result through the same service', async () => {
      const provider = setup()
      const filters = {
        ...query,
        startDate: '2026-11-08',
        endDate: '2026-11-08',
      }
      if (mode === 'live') {
        mockServer.use(
          http.get(base + '/clients/1/kpi', ({ request }) => {
            const day = new URL(request.url).searchParams.get('date_start')
            return envelope({
              date: { date_start: day, date_end: day },
              client: { id: 1 },
              locations: [{ id: 1 }],
              summary: [{ ...row, date: day }],
            })
          }),
          http.get(
            base + '/leads',
            () => new HttpResponse(null, { status: 503 }),
          ),
        )
      }
      const context = unwrap(await provider.authenticate(token, filters))
      const result = unwrap(await getFindings(provider, context, filters))
      const answer = unwrap(
        await answerMetric(provider, context, filters, 'missedCalls'),
      )
      expect(answer.rows.map(({ value }) => value)).toEqual(
        mode === 'fixture' ? [9, 3] : [null, null],
      )
      expect(
        await answerMetric(
          provider,
          context,
          { ...filters, locationId: '4' },
          'missedCalls',
        ),
      ).toEqual({ ok: false, reason: 'forbidden' })
      const repository = createMemoryInbox()
      await collectInbox(repository, result.findings, '2026-11-09T00:00:00Z')
      const items = await repository.list({
        clientId: filters.clientId,
        locationId: filters.locationId,
      })
      if (mode === 'fixture') {
        expect(result.findings).toContainEqual(
          expect.objectContaining({ type: 'missedCalls', delta: 6 }),
        )
        expect(items).toContainEqual(
          expect.objectContaining({ topic: 'missedCalls', status: 'open' }),
        )
      } else {
        expect(result.findings).toEqual([])
        expect(items).toEqual([])
        expect(result.limited).toHaveLength(4)
        expect(result.limited[0]?.reason).toBe(
          'reporting-time-zone-unavailable',
        )
      }
    })

    it('rejects another location, another client, and an unverified context', async () => {
      const provider = setup()
      const context = unwrap(await provider.authenticate(token, query))
      for (const filters of [
        { ...query, clientId: '2' },
        { ...query, locationId: '4' },
      ]) {
        expect(await provider.readReport(context, filters)).toEqual({
          ok: false,
          reason: 'forbidden',
        })
      }
      expect(await provider.readReport({ ...context }, query)).toEqual({
        ok: false,
        reason: 'unauthenticated',
      })
      expect(
        await provider.authenticate(token, { ...query, locationId: '99' }),
      ).toEqual({ ok: false, reason: 'forbidden' })
    })

    it('rejects malformed or reversed ranges and path-like identifiers', async () => {
      const provider = setup()
      const context = unwrap(await provider.authenticate(token, query))
      expect(
        await provider.readReport(context, { ...query, endDate: '2026-10-01' }),
      ).toEqual({ ok: false, reason: 'invalid-query' })
      expect(
        await provider.readReport(context, {
          ...query,
          startDate: '2026-02-30',
        }),
      ).toEqual({ ok: false, reason: 'invalid-query' })
      expect(
        await provider.authenticate(token, { ...query, clientId: '..' }),
      ).toEqual({ ok: false, reason: 'invalid-query' })
    })
  },
)

describe('mocked connected responses', () => {
  it('requires report permission even for a verified account', async () => {
    mockServer.use(
      http.get(base + '/user', () =>
        envelope({ data: { id: 1 }, scope: ['vpn access'] }),
      ),
    )
    expect(
      await createLiveApiProvider(base).authenticate(token, query),
    ).toEqual({
      ok: false,
      reason: 'forbidden',
    })
  })

  it('looks up scope across paginated results and fails closed on a repeated page', async () => {
    useLiveMocks()
    mockServer.use(
      http.get(base + '/clients', ({ request }) =>
        new URL(request.url).searchParams.get('page') === '1'
          ? listing([2], 1, 2)
          : listing([1], 2, 2),
      ),
    )
    const provider = createLiveApiProvider(base)
    expect((await provider.authenticate(token, query)).ok).toBe(true)
    mockServer.use(http.get(base + '/clients', () => listing([2], 1, 2)))
    expect(await provider.authenticate(token, query)).toEqual({
      ok: false,
      reason: 'invalid-response',
    })
  })

  it.each([
    [],
    null,
    undefined,
    [{ ...row, total_booked: null, total_missed: 'unknown' }],
  ])(
    'keeps empty, missing or partial metrics unavailable (%j)',
    async (summary) => {
      useLiveMocks()
      mockServer.use(
        http.get(base + '/clients/1/kpi', () => kpiReply(summary)),
        http.get(
          base + '/leads',
          () => new HttpResponse(null, { status: 503 }),
        ),
      )
      const report = unwrap(await readReport(createLiveApiProvider(base)))
      expect(report.capabilities).toMatchObject({
        bookings: false,
        missedCalls: false,
        spend: false,
        reportingTimeZone: false,
      })
      expect(report.leads).toEqual([])
      expect(report.limitations).toContain('leadDetails')
      expect(report.daily[0]?.booked ?? null).toBeNull()
    },
  )

  it('fails closed if the upstream report includes another location', async () => {
    useLiveMocks()
    mockServer.use(
      http.get(base + '/clients/1/kpi', () =>
        kpiReply([row], [{ id: 4, name: 'Other location' }]),
      ),
    )
    expect(await readReport(createLiveApiProvider(base))).toEqual({
      ok: false,
      reason: 'invalid-response',
    })
  })

  it('rejects an unauthorized or unavailable upstream without using fixture data', async () => {
    useLiveMocks()
    const provider = createLiveApiProvider(base)
    expect(await provider.authenticate(null, query)).toEqual({
      ok: false,
      reason: 'unauthenticated',
    })
    mockServer.use(
      http.get(base + '/user', () => new HttpResponse(null, { status: 401 })),
    )
    expect(await provider.authenticate(token, query)).toEqual({
      ok: false,
      reason: 'unauthenticated',
    })
    mockServer.use(
      http.get(base + '/user', () => new HttpResponse(null, { status: 503 })),
    )
    expect(await provider.authenticate(token, query)).toEqual({
      ok: false,
      reason: 'unavailable',
    })
  })

  it('returns a timeout without retrying the unresponsive upstream', async () => {
    const respond = vi.fn(async () => {
      await delay(100)
      return envelope({})
    })
    mockServer.use(http.get(base + '/user', respond))
    expect(
      await createLiveApiProvider(base, 25).authenticate(token, query),
    ).toEqual({ ok: false, reason: 'timeout' })
    expect(respond).toHaveBeenCalledOnce()
  })
})

it('refuses a mixed-mode configuration and keeps unverified live scope disabled', () => {
  const config = {
    insightsDataMode: 'auto',
    insightsLiveScopeVerified: false,
    public: { showcaseMode: false, apiBaseUrl: base },
  }
  expect(createConfiguredLeadDataProvider(config)).toBeNull()
  expect(() =>
    createConfiguredLeadDataProvider({
      ...config,
      insightsDataMode: 'fixture',
    }),
  ).toThrow('must match')
  expect(() =>
    createConfiguredLeadDataProvider({
      ...config,
      insightsDataMode: 'live',
      public: { ...config.public, showcaseMode: true },
    }),
  ).toThrow('must match')
})
