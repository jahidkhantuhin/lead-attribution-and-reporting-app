import { resolveProviderMode } from '../insights/providers'

export default defineNitroPlugin(() => {
  const config = useRuntimeConfig()
  if (typeof config.public.showcaseMode !== 'boolean')
    throw new Error('NUXT_PUBLIC_SHOWCASE_MODE must be true or false.')
  resolveProviderMode(config)

  if (!config.public.showcaseMode) {
    const url =
      typeof config.public.apiBaseUrl === 'string'
        ? URL.parse(config.public.apiBaseUrl)
        : null
    if (
      !url ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw new Error('Connected mode requires a public HTTP(S) API base URL.')
    }
  }

  if (typeof config.aiEnabled !== 'boolean')
    throw new Error('NUXT_AI_ENABLED must be true or false.')
  if (
    config.aiEnabled &&
    (!['anthropic', 'gemini'].includes(config.llmProvider) ||
      typeof config.llmModel !== 'string' ||
      !config.llmModel.trim() ||
      typeof config.llmApiKey !== 'string' ||
      !config.llmApiKey.trim())
  ) {
    throw new Error(
      'LEADLENS_PRIVATE_RUNTIME: enabled AI requires a provider, model, and API key.',
    )
  }
  if (
    config.aiEnabled &&
    [config.llmDailyBudgetMicros, config.llmAttemptCeilingMicros].some(
      (value) => !Number.isSafeInteger(value) || value <= 0,
    )
  ) {
    throw new Error(
      'LEADLENS_PRIVATE_RUNTIME: enabled AI requires positive cost ceilings in USD millionths.',
    )
  }
})
