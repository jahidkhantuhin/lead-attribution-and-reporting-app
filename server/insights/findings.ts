import type { InsightData, ReportQuery } from './domain'

const dayMs = 86_400_000
const minimumLeads = 20
const maximumFindings = 3
export const metricVersion = '1'

const sum = (
  data: InsightData,
  field: 'leads' | 'booked' | 'notBooked' | 'missed' | 'unscored',
) => data.daily.reduce((total, row) => total + (row[field] ?? 0), 0)

export const metricCatalog = {
  leadVolume: {
    label: 'Lead volume',
    unit: 'count',
    direction: -1,
    minimumChange: 5,
    measure: (data: InsightData) => sum(data, 'leads'),
  },
  bookings: {
    label: 'Booking rate',
    unit: 'percentage-points',
    direction: -1,
    minimumChange: 5,
    measure: (data: InsightData) => {
      const booked = sum(data, 'booked')
      const eligible = booked + sum(data, 'notBooked')
      return eligible >= minimumLeads ? (100 * booked) / eligible : null
    },
  },
  missedCalls: {
    label: 'Missed calls',
    unit: 'count',
    direction: 1,
    minimumChange: 3,
    measure: (data: InsightData) => sum(data, 'missed'),
  },
  scores: {
    label: 'Unscored calls',
    unit: 'count',
    direction: 1,
    minimumChange: 3,
    measure: (data: InsightData) => sum(data, 'unscored'),
  },
} as const

type MetricId = keyof typeof metricCatalog
const metricIds = Object.keys(metricCatalog) as MetricId[]

export function previousPeriod(query: ReportQuery): ReportQuery {
  const start = Date.parse(query.startDate)
  const end = Date.parse(query.endDate)
  const days = (end - start) / dayMs + 1
  const offset = Math.ceil(days / 7) * 7 * dayMs
  const label = (value: number) => new Date(value).toISOString().slice(0, 10)
  return {
    ...query,
    startDate: label(start - offset),
    endDate: label(end - offset),
  }
}

export function evidenceFor(query: ReportQuery) {
  const filters = new URLSearchParams([
    ['client_id', query.clientId],
    ['location_ids', query.locationId],
    ['dates', query.startDate],
    ['dates', query.endDate],
    ['type', 'daily'],
  ])
  return { query, href: '/reports/kpi?' + filters.toString() }
}

export function buildFindings(
  query: ReportQuery,
  current: InsightData,
  previous: InsightData,
) {
  const previousQuery = previousPeriod(query)
  const findings = metricIds.flatMap((metric) => {
    const definition = metricCatalog[metric]
    const unavailable =
      !current.capabilities.reportingTimeZone ||
      !previous.capabilities.reportingTimeZone ||
      !current.client.timeZone ||
      current.client.timeZone !== previous.client.timeZone
        ? 'reporting-time-zone-unavailable'
        : !current.capabilities[metric] ||
            !previous.capabilities[metric] ||
            !current.capabilities.leadVolume ||
            !previous.capabilities.leadVolume
          ? 'metric-data-incomplete'
          : sum(current, 'leads') < minimumLeads ||
              sum(previous, 'leads') < minimumLeads
            ? 'low-volume'
            : null
    const now = unavailable ? null : definition.measure(current)
    const before = unavailable ? null : definition.measure(previous)
    const reason =
      unavailable ??
      (now === null || before === null ? 'low-booking-volume' : null)
    const delta = now === null || before === null ? null : now - before
    const impact =
      delta === null
        ? 0
        : (delta * definition.direction) / definition.minimumChange
    if (!reason && impact < 1) return []
    return [
      {
        id: JSON.stringify([
          metricVersion,
          query.clientId,
          query.locationId,
          query.startDate,
          query.endDate,
          metric,
        ]),
        type: metric,
        unit: definition.unit,
        scope: { clientId: query.clientId, locationId: query.locationId },
        current: now,
        previous: before,
        delta,
        freshness: { current: current.freshness, previous: previous.freshness },
        limitedData: Boolean(reason),
        reason,
        evidence: {
          current: evidenceFor(query),
          previous: evidenceFor(previousQuery),
        },
        impact,
      },
    ]
  })

  return {
    synthetic: current.synthetic,
    findings: findings
      .filter(({ limitedData }) => !limitedData)
      .sort((a, b) => b.impact - a.impact || a.type.localeCompare(b.type))
      .slice(0, maximumFindings),
    limited: findings.filter(({ limitedData }) => limitedData),
  }
}
