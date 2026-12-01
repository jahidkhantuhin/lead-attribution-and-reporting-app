export interface UserContext {
  userId: string
  roles: readonly string[]
  clientIds: readonly string[]
  locationIds: readonly string[]
}

export interface ReportScope {
  clientId: string
  locationId: string
}

export interface ReportQuery extends ReportScope {
  startDate: string
  endDate: string
}

export interface Client {
  id: string
  name: string | null
  timeZone: string | null
}

export interface Location {
  id: string
  clientId: string
  name: string | null
}

export interface Lead {
  sourceRecordId: string | null
  occurredAt: string | null
  kind: 'call' | 'chat' | 'form' | 'facebook-lead'
}

export interface Booking {
  status: 'booked' | 'not-booked'
}

export interface Call extends Lead {
  kind: 'call'
  booking: Booking | null
}

export interface CampaignSpend {
  amount: number
  currency: string
}

export interface DailyCounts {
  date: string
  leads: number | null
  booked: number | null
  notBooked: number | null
  missed: number | null
  unscored: number | null
}

export interface InsightData {
  client: Client
  location: Location
  period: { startDate: string; endDate: string }
  daily: readonly DailyCounts[]
  leads: readonly (Lead | Call)[]
  spend: CampaignSpend | null
  freshness: string | null
  capabilities: {
    leadVolume: boolean
    bookings: boolean
    missedCalls: boolean
    scores: boolean
    uniqueLeads: boolean
    spend: boolean
    reportingTimeZone: boolean
  }
  limitations: readonly string[]
  synthetic: boolean
}

export type ProviderFailure =
  | 'unauthenticated'
  | 'forbidden'
  | 'invalid-query'
  | 'unavailable'
  | 'invalid-response'
  | 'timeout'

export type ProviderResult<T> =
  { ok: true; value: T } | { ok: false; reason: ProviderFailure }

export interface LeadDataProvider {
  authenticate(
    credential: string | null,
    scope: ReportScope,
  ): Promise<ProviderResult<UserContext>>
  readReport(
    context: UserContext,
    query: ReportQuery,
  ): Promise<ProviderResult<InsightData>>
}
