import { describe, expect, it } from 'vitest'
import {
  comparisonPerformance,
  standardPerformance,
  type PerformanceRow,
} from '~/services/client-performance'
import {
  buildLeadReport,
  leadRows,
  type LeadReport,
} from '~/services/lead-attribution'
import { buildTrends } from '~/services/lead-trends'
import { paymentRows } from '~/services/payment-report'

const day = '2024-02-29'
const zeroCount = { total: 0, unique: 0 }

function location(
  overrides: Partial<LeadReport['locations'][number]> = {},
): LeadReport['locations'][number] {
  return {
    location: { id: 1001, name: 'Example Location' },
    date_start: day,
    date_end: day,
    summary: {
      calls: zeroCount,
      chats: zeroCount,
      emails: zeroCount,
      facebook_leads: zeroCount,
    },
    lead_analytics: { adwords: ads(0), facebook: ads(0), aggregate: ads(0) },
    details: {},
    ...overrides,
  }
}

function ads(spend: number, conversions = 0) {
  return {
    total_spend: spend,
    clicks: spend,
    impressions: spend * 10,
    conversions,
  }
}

function performanceRow(
  overrides: Partial<PerformanceRow> = {},
): PerformanceRow {
  return {
    client_id: 1001,
    location_id: 1002,
    location: {
      id: 1002,
      name: 'Example Location',
      adwords_budget: '100.40',
      facebook_budget: '49.90',
    },
    cpl: 15,
    ...overrides,
  }
}

describe('Lead Attribution aggregation', () => {
  it('returns zero counts and empty dates for a report with no locations', () => {
    expect(
      buildLeadReport({ id: 1001, name: 'Example Client', locations: [] }),
    ).toMatchObject({
      summary: { calls: { total: 0, unique: 0 } },
      analytics: { aggregate: { total_spend: 0, conversions: 0 } },
      details: {},
      dateStart: '',
      dateEnd: '',
    })
  })

  it('omits shared Google and aggregate spend while retaining conversions', () => {
    const model = buildLeadReport({
      id: 1001,
      name: 'Example Client',
      locations: [
        location({
          lead_analytics: {
            adwords: ads(30, 1),
            facebook: ads(10, 2),
            aggregate: ads(40, 3),
          },
        }),
        location({
          lead_analytics: {
            adwords: { ...ads(30, 4), account_shared: true },
            facebook: ads(20, 5),
            aggregate: ads(50, 9),
          },
        }),
      ],
    })

    expect(model.analytics).toMatchObject({
      adwords: { total_spend: 30, clicks: 30, conversions: 5 },
      facebook: { total_spend: 30, clicks: 30, conversions: 7 },
      aggregate: { total_spend: 40, clicks: 40, conversions: 12 },
    })
  })

  it('currently sources Facebook unscored calls from Google outcomes (known discrepancy)', () => {
    const model = buildLeadReport({
      id: 1001,
      name: 'Example Client',
      locations: [
        location({
          details: {
            am: {
              adwords: { call_summary: { unscored: 2 } },
              facebook: { call_summary: { unscored: 7, booked: 4 } },
            },
          },
        }),
      ],
    })

    expect(model.sources.facebook.call_summary).toMatchObject({
      unscored: 2,
      booked: 4,
    })
  })

  it('returns combined lead records in descending timestamp order with form and call fields', () => {
    const rows = leadRows(
      {
        calls: [
          {
            id: 1001,
            caller_name: 'Example Caller',
            caller_number: '2025550100',
            call_start: '2024-02-29T14:00:00Z',
          },
        ],
        facebook_leads: [
          {
            id: 1002,
            date: '2024-02-29T15:00:00Z',
            lead: {
              name: 'Example Contact',
              email: 'contact@example.test',
              phone_number: '2025550101',
            },
          },
        ],
      },
      'all',
    )

    expect(rows).toMatchObject([
      {
        id: 1002,
        kind: 'Facebook form',
        name: 'Example Contact',
        phone: '2025550101',
      },
      {
        id: 1001,
        kind: 'Call',
        name: 'Example Caller',
        phone: '2025550100',
        email: '',
      },
    ])
  })
})

describe('Client Performance calculations', () => {
  it('rounds platform budgets and scales the budget by inclusive 30-day periods', () => {
    expect(
      standardPerformance(performanceRow({ total_aggregate_cost: 75 }), [
        '2024-01-01',
        '2024-01-31',
      ]),
    ).toMatchObject({
      total_budget: '150',
      total_aggregate_cost: '75',
      percentageOf_budget_spent: '25%',
    })
  })

  it('reports zero percent spent when paid budget is zero', () => {
    expect(
      standardPerformance(
        performanceRow({
          location: { id: 1002, name: 'Example Location' },
          total_aggregate_cost: 75,
        }),
        [],
      ).percentageOf_budget_spent,
    ).toBe('0%')
  })

  it.each([
    { leads: 3, expected: '33' },
    { leads: 0, expected: 0 },
  ])('calculates SEO cost per lead for $leads leads', ({ leads, expected }) => {
    expect(
      standardPerformance(
        performanceRow({
          location: {
            id: 1002,
            name: 'Example SEO Location',
            monthly_fee: 100,
          },
          total_leads: leads,
        }),
        [],
      ).total_cpl,
    ).toBe(expected)
  })

  it('reports zero percentage change when the comparison call count is zero', () => {
    const result = comparisonPerformance(
      performanceRow({ total_calls: 10 }),
      performanceRow({ total_calls: 0 }),
      '2024-02',
      '2024-01',
    )
    expect(result).toMatchObject({
      diff_of_total_calls: '10',
      percentage_diff_of_total_calls: '0',
    })
  })
})

describe('Lead Trends averages', () => {
  it('currently uses 28 days in a leap-year February (known legacy discrepancy)', () => {
    const result = buildTrends({
      '2024-02': [
        {
          month_year: 'February 2024',
          lead_type: 'call',
          conversion_status: null,
          total_leads: 29,
        },
      ],
    })
    expect(result.rows[0]).toMatchObject({
      total_calls: 29,
      avg_total_calls: '1.04',
    })
  })
})

describe('Scorer Payments totals', () => {
  it('sums the individually rounded currency amounts', () => {
    const rating = {
      id: 1001,
      name: 'Example Client',
      total_calls: '1',
      total_call_duration: '4',
      total_rating_time: '1',
    }
    const { rows, total } = paymentRows({
      pay_rate: 20,
      ratings: [rating, { ...rating, id: 1002 }],
    })

    expect(rows.map((row) => row.total)).toEqual(['$0.01', '$0.01', '$0.02'])
    expect(total).toMatchObject({
      total_calls: 2,
      total_call_duration: '00:08',
      total_rating_time: '00:02',
    })
  })

  it('keeps the zero totals row when there are no ratings', () => {
    const { rows } = paymentRows({ pay_rate: 0, ratings: [] })
    expect(rows).toMatchObject([
      {
        id: 'totals',
        total: '$0.00',
        total_calls: 0,
        total_rating_time: '00:00',
      },
    ])
  })
})
