import { createHash } from 'node:crypto'
import { z } from 'zod'
import { metricCatalog, type buildFindings } from './findings'

type Findings = ReturnType<typeof buildFindings>
type Finding = Findings['findings'][number]
type ModelFinding = Pick<Finding, 'type' | 'current' | 'previous' | 'delta'>
export const focusSchema = z.strictObject({
  order: z.array(
    z.strictObject({
      finding: z.number().int(),
      focus: z.enum(['metric', 'coverage']),
    }),
  ),
})

export interface LlmClient {
  selectFocus(findings: readonly ModelFinding[]): Promise<unknown>
}

const guidance = {
  leadVolume: [
    'A change in lead intake could contribute.',
    'Check lead intake by day.',
  ],
  bookings: [
    'A shift in call outcomes could contribute.',
    'Review booked and not-booked calls.',
  ],
  missedCalls: [
    'Changes in call handling could contribute.',
    'Review missed calls by day.',
  ],
  scores: [
    'A review backlog could contribute.',
    'Check the unscored-call queue.',
  ],
} satisfies Record<Finding['type'], [string, string]>

function render(finding: Finding, focus: 'metric' | 'coverage') {
  const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
  const percent = finding.type === 'bookings' ? '%' : ''
  const metric = metricCatalog[finding.type].label
  const [possibleExplanation, nextStep] =
    focus === 'coverage'
      ? [
          'A change in reporting coverage could contribute.',
          'Check coverage for both periods in Location KPIs.',
        ]
      : guidance[finding.type]
  return {
    id: finding.id,
    whatChanged: `${metric} moved from ${format.format(finding.previous!)}${percent} to ${format.format(finding.current!)}${percent}.`,
    possibleExplanation,
    nextStep,
    evidence: finding.evidence,
  }
}

const cache = new Map<
  string,
  { order: z.infer<typeof focusSchema>['order']; expires: number }
>()
const maxCached = 128
const perUserMinute = 4
const dailySelections = 100
const usage = {
  day: -1,
  total: 0,
  users: new Map<string, { minute: number; count: number }>(),
}

export function reserveModelSelection(
  principal: string,
  now: number,
  dailyLimit: number,
) {
  const day = Math.floor(now / 86_400_000)
  const minute = Math.floor(now / 60_000)
  if (usage.day !== day) {
    usage.day = day
    usage.total = 0
    usage.users.clear()
  }
  const previous = usage.users.get(principal)
  const count = previous?.minute === minute ? previous.count : 0
  if (
    usage.total >= Math.min(dailySelections, dailyLimit) ||
    count >= perUserMinute
  )
    return false
  usage.users.set(principal, { minute, count: count + 1 })
  usage.total++
  return true
}

export async function buildPerformanceBrief(
  result: Findings,
  options: {
    principal: string
    model: string
    llm?: LlmClient
    now?: number
    dailyLimit?: number
  },
) {
  const findings = result.findings
    .filter(({ current, previous, delta }) =>
      [current, previous, delta].every(
        (value) => typeof value === 'number' && Number.isFinite(value),
      ),
    )
    .slice(0, 3)
  const fallback = findings.map((finding) => render(finding, 'metric'))
  const brief = (
    entries = fallback,
    narration: 'deterministic' | 'assisted' = 'deterministic',
  ) => ({
    entries,
    narration,
    synthetic: result.synthetic,
    limited: result.limited.map(({ type, reason }) => ({
      label: metricCatalog[type].label,
      reason,
    })),
  })
  if (!options.llm || !findings.length) return brief()

  // Project numeric facts and catalog IDs only. Keep scope, links and text in LeadLens.
  const input = findings.map(({ type, current, previous, delta }) => ({
    type,
    current,
    previous,
    delta,
  }))
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        'brief-v1',
        options.model,
        options.principal,
        result.synthetic,
        findings.map(({ id }) => id),
        input,
      ]),
    )
    .digest('hex')
  const now = options.now ?? Date.now()
  const cached = cache.get(key)
  if (cached && cached.expires > now)
    return brief(
      cached.order.map(({ finding, focus }) =>
        render(findings[finding]!, focus),
      ),
      'assisted',
    )
  if (
    !reserveModelSelection(
      options.principal,
      now,
      options.dailyLimit ?? dailySelections,
    )
  )
    return brief()
  try {
    const output = focusSchema.safeParse(await options.llm.selectFocus(input))
    if (!output.success) return brief()
    const { order } = output.data
    if (
      order.length !== findings.length ||
      new Set(order.map(({ finding }) => finding)).size !== findings.length ||
      order.some(({ finding }) => finding < 0 || finding >= findings.length)
    )
      return brief()
    if (!cache.has(key) && cache.size >= maxCached) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, { order, expires: now + 300_000 })
    return brief(
      order.map(({ finding, focus }) => render(findings[finding]!, focus)),
      'assisted',
    )
  } catch {
    return brief()
  }
}
