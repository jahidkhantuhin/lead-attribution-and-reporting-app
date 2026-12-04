import { z } from 'zod'
import type { LeadDataProvider, ReportQuery, UserContext } from './domain'
import { evidenceFor, metricCatalog, previousPeriod } from './findings'

const phrases = {
  'lead volume': 'leadVolume',
  'booking rate': 'bookings',
  'missed calls': 'missedCalls',
  'unscored calls': 'scores',
} as const
type Phrase = keyof typeof phrases
export interface AskModel {
  select(phrase: Phrase): Promise<unknown>
}
const toolInput = z.strictObject({
  metric: z.enum(['leadVolume', 'bookings', 'missedCalls', 'scores']),
})

export async function selectMetric(question: string, model?: AskModel) {
  const normalized = question
    .toLowerCase()
    .trim()
    .replace(/[?.]$/, '')
    .replace(/\s+/g, ' ')
  const phrasing =
    /^(?:(?:compare|show me|what is the|what was the|how many) )?(lead volume|booking rate|missed calls|unscored calls)(?: for this period)?$/.exec(
      normalized,
    )
  if (!phrasing) return null
  const phrase = phrasing[1] as Phrase
  const metric = phrases[phrase]
  if (model) {
    try {
      const result = toolInput.safeParse(await model.select(phrase))
      if (result.success && result.data.metric === metric)
        return result.data.metric
    } catch {
      // The catalog can resolve supported questions without a model.
    }
  }
  return metric
}

export async function answerMetric(
  provider: LeadDataProvider,
  user: UserContext,
  query: ReportQuery,
  metric: keyof typeof metricCatalog,
) {
  const prior = previousPeriod(query)
  const [current, previous] = await Promise.all([
    provider.readReport(user, query),
    provider.readReport(user, prior),
  ])
  if (!current.ok) return current
  if (!previous.ok) return previous
  const definition = metricCatalog[metric]
  const zone = current.value.client.timeZone
  const comparable = Boolean(
    zone &&
    zone === previous.value.client.timeZone &&
    current.value.capabilities.reportingTimeZone &&
    previous.value.capabilities.reportingTimeZone,
  )
  const rows = [current.value, previous.value].map((data) => ({
    ...data.period,
    value:
      comparable && data.capabilities[metric] ? definition.measure(data) : null,
    freshness: data.freshness,
  }))
  const limited = rows.some(({ value }) => value === null)
  const values = rows.map(({ value }) =>
    value === null
      ? 'unavailable'
      : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(
          value,
        ) + (metric === 'bookings' ? '%' : ''),
  )
  return {
    ok: true as const,
    value: {
      metric: definition.label,
      rows,
      limited,
      synthetic: current.value.synthetic,
      answer: limited
        ? 'Some data needed for this comparison is unavailable.'
        : `${definition.label} was ${values[0]} for the selected period and ${values[1]} for the previous matching period.`,
      evidence: evidenceFor(query).href,
    },
  }
}
