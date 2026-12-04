import { z } from 'zod'
import { createAnthropicBrief } from '../../insights/anthropic-brief'
import { createGemini } from '../../insights/gemini'
import type { ProviderFailure } from '../../insights/domain'
import {
  allowFindingsRequest,
  getFindings,
} from '../../insights/findings-service'
import {
  createConfiguredLeadDataProvider,
  resolveProviderMode,
} from '../../insights/providers'
import { date, idString } from '../../insights/schemas'
import { buildPerformanceBrief } from '../../insights/performance-brief'

// Evidence links use the existing report's positive integer filters.
const evidenceId = idString.refine(
  (value) => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)),
)
const filters = z
  .strictObject({
    clientId: evidenceId,
    locationId: evidenceId,
    startDate: date,
    endDate: date,
    view: z.literal('brief').optional(),
  })
  .refine(({ startDate, endDate }) => {
    const duration = Date.parse(endDate) - Date.parse(startDate)
    return duration >= 0 && duration < 366 * 86_400_000
  })
const failures = {
  unauthenticated: [401, 'Sign in to view insights.'],
  forbidden: [403, 'This report is outside your permitted scope.'],
  'invalid-query': [
    400,
    'Provide a client, location, and valid reporting period.',
  ],
  unavailable: [503, 'Insights are temporarily unavailable.'],
  'invalid-response': [502, 'Report data is temporarily unavailable.'],
  timeout: [504, 'The report provider timed out.'],
  'rate-limit': [429, 'Too many insights requests. Try again shortly.'],
} as const satisfies Record<
  ProviderFailure | 'rate-limit',
  readonly [number, string]
>

export default defineLeadLensRoute(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const fail = (code: keyof typeof failures) => {
    const [status, message] = failures[code]
    setResponseStatus(event, status)
    return { error: { code, message, requestId: event.context.requestId } }
  }
  const query = filters.safeParse(getQuery(event))
  if (!query.success) return fail('invalid-query')
  const config = useRuntimeConfig(event)
  const provider = createConfiguredLeadDataProvider(config)
  if (!provider) return fail('unavailable')
  const credential =
    getRequestHeader(event, 'authorization')?.match(/^Bearer (\S+)$/i)?.[1] ??
    null
  const session = await provider.authenticate(credential, query.data)
  if (!session.ok) return fail(session.reason)
  if (!allowFindingsRequest(session.value, resolveProviderMode(config))) {
    setResponseHeader(event, 'Retry-After', 60)
    return fail('rate-limit')
  }
  const { view, ...period } = query.data
  const result = await getFindings(provider, session.value, period)
  if (!result.ok) return fail(result.reason)
  if (view !== 'brief') return { data: result.value }
  const brief = await buildPerformanceBrief(result.value, {
    principal: JSON.stringify([
      resolveProviderMode(config),
      session.value.userId,
    ]),
    model: config.llmProvider + ':' + config.llmModel,
    dailyLimit: config.aiEnabled
      ? Math.floor(
          config.llmDailyBudgetMicros / 2 / config.llmAttemptCeilingMicros,
        )
      : 0,
    llm: config.aiEnabled
      ? config.llmProvider === 'gemini'
        ? createGemini(config.llmApiKey, config.llmModel).brief
        : createAnthropicBrief(config.llmApiKey, config.llmModel)
      : undefined,
  })
  return { data: brief }
})
