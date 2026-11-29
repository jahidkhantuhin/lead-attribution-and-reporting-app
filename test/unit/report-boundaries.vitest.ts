import { describe, expect, it } from 'vitest'
import { periodRange } from '~/services/client-performance'
import { dayRange, filterId, reportDate } from '~/services/report-filters'
import { formatReportRange, getReportRange } from '~/services/report-period'
import { useFakeClock } from '../support/fake-clock'

describe('report calendar periods', () => {
  useFakeClock(new Date(2024, 2, 10, 12))

  it.each([
    ['this_week', '2024-03-04', '2024-03-10'],
    ['last_week', '2024-02-26', '2024-03-03'],
    ['this_month', '2024-03-01', '2024-03-31'],
    ['last_month', '2024-02-01', '2024-02-29'],
  ] as const)('uses calendar boundaries for %s', (period, start, end) => {
    expect(getReportRange(period)).toEqual({ date_start: start, date_end: end })
  })

  it('crosses the year boundary for a previous-week filter', () => {
    expect(getReportRange('last_week', new Date(2025, 0, 6, 12))).toEqual({
      date_start: '2024-12-30',
      date_end: '2025-01-05',
    })
  })

  it('serializes the local calendar date with padded digits', () => {
    expect(reportDate(new Date(2024, 0, 5, 23, 30))).toBe('2024-01-05')
  })
})

describe('report period labels', () => {
  it.each([
    ['2024-02-29', '2024-02-29', 'Feb 29, 2024'],
    ['2024-02-27', '2024-02-29', 'Feb 27–29, 2024'],
    ['2024-02-28', '2024-03-02', 'Feb 28–Mar 2, 2024'],
    ['2024-12-31', '2025-01-01', 'Dec 31, 2024–Jan 1, 2025'],
  ])('formats %s through %s without shifting the date', (start, end, label) => {
    expect(formatReportRange(start, end)).toBe(label)
  })

  it.each([
    ['2024-02', ['2024-02-01', '2024-02-29']],
    ['2025-02', ['2025-02-01', '2025-02-28']],
    ['', []],
  ])('expands comparison month %s', (month, dates) => {
    expect(periodRange(month)).toEqual(dates)
  })
})

describe('route filter normalization', () => {
  it('keeps date strings in query order and ignores other values', () => {
    expect(dayRange(['2024-03-03', null, 'March 4', '2024-03-01', 7])).toEqual([
      '2024-03-03',
      '2024-03-01',
    ])
  })

  it('accepts a single date query string', () => {
    expect(dayRange('2024-02-29')).toEqual(['2024-02-29'])
  })

  it('currently validates the date shape without checking the calendar date', () => {
    expect(dayRange('2024-02-30')).toEqual(['2024-02-30'])
  })

  it.each([
    { input: ['1001', '1002'], expected: 1001 },
    { input: '9007199254740991', expected: Number.MAX_SAFE_INTEGER },
    { input: '9007199254740992', expected: null },
    { input: '1.5', expected: null },
    { input: '0', expected: null },
    { input: null, expected: null },
  ])('normalizes record filter $input to $expected', ({ input, expected }) => {
    expect(filterId(input)).toBe(expected)
  })
})
