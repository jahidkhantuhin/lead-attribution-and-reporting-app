import { createHash } from 'node:crypto'
import type { LeadDataProvider, ReportQuery, UserContext } from './domain'
import { buildFindings, metricVersion, previousPeriod } from './findings'

const ttlMs = 60_000
const maxKeys = 256
const maxRequests = 30
const cache = new Map<
  string,
  { value: ReturnType<typeof buildFindings>; expires: number }
>()
const quotas = new Map<string, { count: number; expires: number }>()

function trim(map: Map<string, unknown>, key: string) {
  if (!map.has(key) && map.size >= maxKeys) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) map.delete(oldest)
  }
}

export function allowFindingsRequest(
  context: UserContext,
  provider: 'fixture' | 'live',
  now = Date.now(),
) {
  const key = JSON.stringify([provider, context.userId])
  const quota = quotas.get(key)
  if (quota && quota.expires > now) {
    if (quota.count >= maxRequests) return false
    quota.count++
  } else {
    if (!quota && quotas.size >= maxKeys) {
      for (const [principal, entry] of quotas) {
        if (entry.expires <= now) quotas.delete(principal)
      }
      if (quotas.size >= maxKeys) return false
    }
    quotas.set(key, { count: 1, expires: now + ttlMs })
  }
  return true
}

export async function getFindings(
  provider: LeadDataProvider,
  context: UserContext,
  query: ReportQuery,
) {
  const [current, previous] = await Promise.all([
    provider.readReport(context, query),
    provider.readReport(context, previousPeriod(query)),
  ])
  if (!current.ok) return current
  if (!previous.ok) return previous
  const version = [current.value, previous.value].map(
    ({ daily, freshness, capabilities, client }) => [
      daily,
      freshness,
      capabilities,
      client.timeZone,
    ],
  )
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        'leadlens.findings.cache',
        metricVersion,
        current.value.synthetic,
        context.userId,
        context.roles,
        context.clientIds,
        context.locationIds,
        query,
        version,
      ]),
    )
    .digest('hex')
  const now = Date.now()
  const cached = cache.get(key)
  if (cached && cached.expires > now)
    return { ok: true as const, value: cached.value }
  const value = buildFindings(query, current.value, previous.value)
  trim(cache, key)
  cache.set(key, { value, expires: now + ttlMs })
  return { ok: true as const, value }
}
