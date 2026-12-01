import Anthropic from '@anthropic-ai/sdk'
import type { LlmClient } from './performance-brief'

const schema = {
  type: 'object',
  required: ['order'],
  additionalProperties: false,
  properties: {
    order: {
      type: 'array',
      items: {
        type: 'object',
        required: ['finding', 'focus'],
        additionalProperties: false,
        properties: {
          finding: { type: 'integer' },
          focus: { type: 'string', enum: ['metric', 'coverage'] },
        },
      },
    },
  },
}

export function createAnthropicBrief(apiKey: string, model: string): LlmClient {
  const client = new Anthropic({ apiKey, timeout: 3500, maxRetries: 0 })
  return {
    async selectFocus(findings) {
      const content = JSON.stringify(findings)
      if (content.length > 1024) throw new Error('LEADLENS_BRIEF_INPUT_LIMIT')
      for (let attempt = 0; ; attempt++) {
        try {
          const response = await client.messages.create({
            model,
            max_tokens: 256,
            system:
              'Rank the provided findings by review priority. Return each zero-based finding index exactly once. Choose metric focus for operational review or coverage focus for a data quality check. Return only the schema fields.',
            messages: [{ role: 'user', content }],
            output_config: { format: { type: 'json_schema', schema } },
          })
          const block = response.content[0]
          if (response.stop_reason !== 'end_turn' || block?.type !== 'text')
            return null
          const parsed: unknown = JSON.parse(block.text)
          return parsed
        } catch (error) {
          const retryable =
            error instanceof Anthropic.APIConnectionError ||
            (error instanceof Anthropic.APIError &&
              (error.status === 429 || (error.status ?? 0) >= 500))
          if (attempt || !retryable) throw error
          await new Promise((resolve) => setTimeout(resolve, 200))
        }
      }
    },
  }
}
