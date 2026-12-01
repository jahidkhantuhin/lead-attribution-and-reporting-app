import type {
  Call,
  DailyCounts,
  InsightData,
  Lead,
  LeadDataProvider,
  ProviderFailure,
  ProviderResult,
  ReportQuery,
  UserContext,
} from './domain'
import { attribution, date, directory, id, kpi, session } from './schemas'

type Query = Record<string, string | number | string[]>
export type ReadUpstream = (
  path: string,
  query: Query,
  credential: string | null,
) => Promise<ProviderResult<unknown>>

const failure = <T>(reason: ProviderFailure): ProviderResult<T> => ({
  ok: false,
  reason,
})
const success = <T>(value: T): ProviderResult<T> => ({ ok: true, value })
function utc(value: string | null | undefined) {
  const milliseconds = value ? Date.parse(value) : NaN
  return Number.isFinite(milliseconds)
    ? new Date(milliseconds).toISOString()
    : null
}
const maxDays = 366
const pageSize = 100
const maxPages = 20

export function createLeadDataProvider(
  read: ReadUpstream,
  synthetic: boolean,
): LeadDataProvider {
  const credentials = new WeakMap<UserContext, string | null>()
  async function contains(
    path: string,
    expectedId: string,
    credential: string | null,
  ) {
    let seen = 0
    for (let page = 1; page <= maxPages; page++) {
      const response = await read(path, { page, limit: pageSize }, credential)
      if (!response.ok) return response
      const parsed = directory.safeParse(response.value)
      if (!parsed.success) return failure<boolean>('invalid-response')
      const { pagination, result } = parsed.data.data
      if (pagination.current_page !== page)
        return failure<boolean>('invalid-response')
      seen += result.length
      if (seen > pagination.total) return failure<boolean>('invalid-response')
      if (result.some(({ id: candidate }) => candidate === expectedId))
        return success(true)
      if (seen === pagination.total) return success(false)
      if (!result.length) return failure<boolean>('invalid-response')
    }
    return failure<boolean>('unavailable')
  }

  return {
    async authenticate(credential, scope) {
      if (!synthetic && (!credential || !/^\S+$/.test(credential)))
        return failure('unauthenticated')
      if (
        !id.safeParse(scope.clientId).success ||
        !id.safeParse(scope.locationId).success
      )
        return failure('invalid-query')
      const response = await read('/user?noswal', {}, credential)
      if (!response.ok) return response
      const parsed = session.safeParse(response.value)
      if (!parsed.success) return failure('invalid-response')
      const account = parsed.data.data
      if (
        !account.scope.some(
          (permission) =>
            permission === 'view reports' || permission === 'create report',
        )
      )
        return failure('forbidden')
      const client = await contains('/clients', scope.clientId, credential)
      if (!client.ok) return client
      if (!client.value) return failure('forbidden')
      const location = await contains(
        `/clients/${encodeURIComponent(scope.clientId)}/locations`,
        scope.locationId,
        credential,
      )
      if (!location.ok) return location
      if (!location.value) return failure('forbidden')
      const { id: userId, role } = 'data' in account ? account.data : account
      const context = Object.freeze({
        userId,
        roles: Object.freeze(
          typeof role === 'string'
            ? [role]
            : (role?.map(({ name }) => name) ?? []),
        ),
        clientIds: Object.freeze([scope.clientId]),
        locationIds: Object.freeze([scope.locationId]),
      })
      credentials.set(context, synthetic ? null : credential)
      return success(context)
    },

    async readReport(context, query) {
      if (!credentials.has(context)) return failure('unauthenticated')
      if (
        !context.clientIds.includes(query.clientId) ||
        !context.locationIds.includes(query.locationId)
      )
        return failure('forbidden')
      if (
        !date.safeParse(query.startDate).success ||
        !date.safeParse(query.endDate).success
      )
        return failure('invalid-query')
      const days =
        (Date.parse(query.endDate) - Date.parse(query.startDate)) / 86_400_000 +
        1
      if (days < 1 || days > maxDays) return failure('invalid-query')

      const credential = credentials.get(context) ?? null
      const params = {
        client_id: query.clientId,
        location_ids: [query.locationId],
        date_start: query.startDate,
        date_end: query.endDate,
      }
      const response = await read(
        `/clients/${encodeURIComponent(query.clientId)}/kpi`,
        { ...params, type: 'daily' },
        credential,
      )
      if (!response.ok) return response
      const parsed = kpi.safeParse(response.value)
      if (!parsed.success) return failure('invalid-response')
      const details = await read('/leads', params, credential)
      if (
        !details.ok &&
        ['unauthenticated', 'forbidden'].includes(details.reason)
      )
        return details
      return normalizeReport(
        query,
        days,
        parsed.data.data,
        details.ok ? details.value : null,
        synthetic,
      )
    },
  }
}

function normalizeReport(
  query: ReportQuery,
  days: number,
  report: ReturnType<typeof kpi.parse>['data'],
  details: unknown,
  synthetic: boolean,
): ProviderResult<InsightData> {
  const { startDate, endDate, clientId, locationId } = query
  const location = report.locations[0]
  if (
    report.client.id !== clientId ||
    report.locations.length !== 1 ||
    location?.id !== locationId ||
    report.date.date_start !== startDate ||
    report.date.date_end !== endDate
  )
    return failure('invalid-response')
  const daily: DailyCounts[] = (report.summary ?? [])
    .map((row) => ({
      date: row.date,
      leads: row.total_leads ?? null,
      booked: row.total_booked ?? null,
      notBooked: row.total_not_booked ?? null,
      missed: row.total_missed ?? null,
      unscored: row.total_not_scored ?? null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const dates = new Set(daily.map((row) => row.date))
  if (
    dates.size !== daily.length ||
    daily.some(({ date }) => date < startDate || date > endDate)
  )
    return failure('invalid-response')

  const parsed = attribution.safeParse(details)
  const attributionReport = parsed.success ? parsed.data.data : null
  const attributionLocation = attributionReport?.locations[0]
  if (
    attributionReport &&
    (attributionReport.id !== clientId ||
      attributionReport.locations.length !== 1 ||
      attributionLocation?.location.id !== locationId ||
      attributionLocation.date_start !== startDate ||
      attributionLocation.date_end !== endDate)
  )
    return failure('invalid-response')
  const records = attributionLocation?.details
  const calls: Call[] = (records?.calls ?? []).map((record) => ({
    kind: 'call',
    sourceRecordId: record.id ?? null,
    occurredAt: utc(record.call_start ?? record.date),
    booking: record.score?.booked_appointment
      ? {
          status:
            record.score.booked_appointment === 'yes' ? 'booked' : 'not-booked',
        }
      : null,
  }))
  const leads: Lead[] = [
    ...(records?.chats ?? []).map((record): Lead => ({
      kind: 'chat',
      sourceRecordId: record.id ?? null,
      occurredAt: utc(record.chat_date ?? record.date),
    })),
    ...(records?.emails ?? []).map((record): Lead => ({
      kind: 'form',
      sourceRecordId: record.id ?? null,
      occurredAt: utc(record.date),
    })),
    ...(records?.facebook_leads ?? []).map((record): Lead => ({
      kind: 'facebook-lead',
      sourceRecordId: record.id ?? null,
      occurredAt: utc(record.date),
    })),
  ]
  const covered = (field: keyof Omit<DailyCounts, 'date'>) =>
    daily.length === days && daily.every((row) => row[field] !== null)
  const capabilities = {
    leadVolume: covered('leads'),
    bookings: covered('booked') && covered('notBooked'),
    missedCalls: covered('missed'),
    scores: covered('unscored'),
    uniqueLeads: false,
    spend: false,
    reportingTimeZone: synthetic,
  }
  const limitations = Object.entries(capabilities)
    .filter(([, supported]) => !supported)
    .map(([key]) => key)
  if (!records || Object.values(records).some((list) => !list))
    limitations.push('leadDetails')
  return success({
    client: {
      id: clientId,
      name: report.client.name ?? null,
      timeZone: synthetic ? 'UTC' : null,
    },
    location: { id: locationId, clientId, name: location.name ?? null },
    period: { startDate, endDate },
    daily,
    leads: [...calls, ...leads],
    spend: null,
    freshness: utc(
      attributionReport?.cache?.created_at ??
        attributionReport?.cache?.cache?.created_at,
    ),
    capabilities,
    limitations,
    synthetic,
  })
}
