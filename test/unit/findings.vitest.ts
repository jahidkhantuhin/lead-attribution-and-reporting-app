import { describe, expect, it } from 'vitest'
import type {
  DailyCounts,
  InsightData,
  ReportQuery,
} from '../../server/insights/domain'
import {
  buildFindings,
  evidenceFor,
  previousPeriod,
} from '../../server/insights/findings'

const query = {
  clientId: '1',
  locationId: '4',
  startDate: '2026-03-08',
  endDate: '2026-03-08',
}
const baseline = { leads: 40, booked: 26, notBooked: 4, missed: 4, unscored: 2 }

function data(
  period: ReportQuery,
  counts: Partial<DailyCounts> = {},
): InsightData {
  return {
    client: { id: period.clientId, name: null, timeZone: 'America/New_York' },
    location: { id: period.locationId, clientId: period.clientId, name: null },
    period: { startDate: period.startDate, endDate: period.endDate },
    daily: [{ date: period.startDate, ...baseline, ...counts }],
    leads: [],
    spend: null,
    freshness: '2026-03-09T00:00:00Z',
    capabilities: {
      leadVolume: true,
      bookings: true,
      missedCalls: true,
      scores: true,
      uniqueLeads: false,
      spend: false,
      reportingTimeZone: true,
    },
    limitations: [],
    synthetic: true,
  }
}

describe('deterministic findings', () => {
  it('compares the same weekdays across DST and avoids overlapping periods', () => {
    expect(previousPeriod(query)).toMatchObject({
      startDate: '2026-03-01',
      endDate: '2026-03-01',
    })
    expect(previousPeriod({ ...query, endDate: '2026-03-15' })).toMatchObject({
      startDate: '2026-02-22',
      endDate: '2026-03-01',
    })
  })

  it('ranks adverse changes, caps results, and retains current and previous evidence', () => {
    const current = data(query, {
      leads: 25,
      booked: 12,
      notBooked: 12,
      missed: 16,
      unscored: 5,
    })
    const previous = data(previousPeriod(query))
    const result = buildFindings(query, current, previous)
    expect(result.findings.map(({ type }) => type)).toEqual([
      'bookings',
      'missedCalls',
      'leadVolume',
    ])
    const missed = result.findings.find(({ type }) => type === 'missedCalls')
    expect(missed).toMatchObject({
      current: 16,
      previous: 4,
      delta: 12,
      limitedData: false,
      evidence: {
        current: evidenceFor(query),
        previous: evidenceFor(previousPeriod(query)),
      },
    })
    expect(buildFindings(query, current, previous)).toEqual(result)
    const url = new URL(missed!.evidence.current.href, 'https://example.test')
    expect(url.pathname).toBe('/reports/kpi')
    expect(url.searchParams.getAll('dates')).toEqual([
      query.startDate,
      query.endDate,
    ])
  })

  it('suppresses noise at low volume and handles a zero booking denominator', () => {
    const previous = data(previousPeriod(query))
    expect(
      buildFindings(query, data(query, { leads: 19 }), previous).limited,
    ).toHaveLength(4)
    const result = buildFindings(
      query,
      data(query, { booked: 0, notBooked: 0 }),
      previous,
    )
    expect(result.limited).toEqual([
      expect.objectContaining({
        type: 'bookings',
        delta: null,
        reason: 'low-booking-volume',
      }),
    ])
    expect(result.findings).toEqual([])
  })

  it('returns limited reasons when capabilities or reporting time zones are missing', () => {
    const previous = data(previousPeriod(query))
    const current = data(query)
    current.capabilities.scores = false
    expect(buildFindings(query, current, previous).limited).toEqual([
      expect.objectContaining({
        type: 'scores',
        reason: 'metric-data-incomplete',
      }),
    ])
    current.client.timeZone = null
    expect(
      buildFindings(query, current, previous).limited.map(
        ({ reason }) => reason,
      ),
    ).toEqual(Array(4).fill('reporting-time-zone-unavailable'))
  })
})
