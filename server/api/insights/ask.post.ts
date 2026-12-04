import { z } from 'zod'
import { createAnthropicAsk } from '../../insights/anthropic-ask'
import { createGemini } from '../../insights/gemini'
import { answerMetric, selectMetric } from '../../insights/ask'
import { allowFindingsRequest } from '../../insights/findings-service'
import { reserveModelSelection } from '../../insights/performance-brief'
import {
  createConfiguredLeadDataProvider,
  resolveProviderMode,
} from '../../insights/providers'
import { date, idString } from '../../insights/schemas'

const evidenceId = idString.refine(
  (value) => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)),
)
const schema = z
  .strictObject({
    question: z.string().trim().min(1).max(200),
    clientId: evidenceId,
    locationId: evidenceId,
    startDate: date,
    endDate: date,
  })
  .refine(({ startDate, endDate }) => {
    const duration = Date.parse(endDate) - Date.parse(startDate)
    return duration >= 0 && duration < 366 * 86_400_000
  })

export default defineLeadLensRoute(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const fail = (status: number, code: string) => {
    setResponseStatus(event, status)
    return {
      error: {
        code,
        message: 'Unable to answer this question with the supplied selection.',
        requestId: event.context.requestId,
      },
    }
  }
  const body = await readInsightsBody(event)
  if (!body.ok)
    return fail(
      body.status,
      body.status === 413 ? 'body-too-large' : 'invalid-input',
    )
  const input = schema.safeParse(body.body)
  if (!input.success) return fail(400, 'invalid-input')
  const config = useRuntimeConfig(event)
  const provider = createConfiguredLeadDataProvider(config)
  if (!provider) return fail(503, 'unavailable')
  const { question, ...query } = input.data
  const token =
    getRequestHeader(event, 'authorization')?.match(/^Bearer (\S+)$/i)?.[1] ??
    null
  const session = await provider.authenticate(token, query)
  const providerError = (reason: string) =>
    reason === 'forbidden'
      ? fail(403, reason)
      : reason === 'unauthenticated'
        ? fail(401, reason)
        : fail(503, 'unavailable')
  if (!session.ok) return providerError(session.reason)
  const mode = resolveProviderMode(config)
  if (!allowFindingsRequest(session.value, mode)) {
    setResponseHeader(event, 'Retry-After', 60)
    return fail(429, 'rate-limit')
  }
  const model = config.aiEnabled
    ? {
        async select(
          phrase: Parameters<
            ReturnType<typeof createAnthropicAsk>['select']
          >[0],
        ) {
          const limit = Math.floor(
            config.llmDailyBudgetMicros / 2 / config.llmAttemptCeilingMicros,
          )
          if (
            !reserveModelSelection(
              JSON.stringify([mode, session.value.userId]),
              Date.now(),
              limit,
            )
          )
            return null
          const adapter =
            config.llmProvider === 'gemini'
              ? createGemini(config.llmApiKey, config.llmModel).ask
              : createAnthropicAsk(config.llmApiKey, config.llmModel)
          return adapter.select(phrase)
        },
      }
    : undefined
  const metric = await selectMetric(question, model)
  if (!metric)
    return {
      data: {
        answer:
          'Choose one metric to compare: lead volume, booking rate, missed calls, or unscored calls.',
      },
    }
  const result = await answerMetric(provider, session.value, query, metric)
  return result.ok ? { data: result.value } : providerError(result.reason)
})
