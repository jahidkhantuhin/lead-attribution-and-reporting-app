import Anthropic from '@anthropic-ai/sdk'
import type { AskModel } from './ask'

export function createAnthropicAsk(apiKey: string, model: string): AskModel {
  const client = new Anthropic({ apiKey, timeout: 3500, maxRetries: 0 })
  return {
    async select(phrase) {
      const response = await client.messages.create({
        model,
        max_tokens: 128,
        messages: [{ role: 'user', content: phrase }],
        system:
          'LEADLENS_ASK_TOOL: select the metric that matches the supplied catalog phrase.',
        tool_choice: {
          type: 'tool',
          name: 'select_metric',
          disable_parallel_tool_use: true,
        },
        tools: [
          {
            name: 'select_metric',
            description: 'Select one metric from the LeadLens catalog.',
            input_schema: {
              type: 'object',
              properties: {
                metric: {
                  type: 'string',
                  enum: ['leadVolume', 'bookings', 'missedCalls', 'scores'],
                },
              },
              required: ['metric'],
              additionalProperties: false,
            },
          },
        ],
      })
      const tool = response.content[0]
      return response.stop_reason === 'tool_use' &&
        response.content.length === 1 &&
        tool?.type === 'tool_use' &&
        tool.name === 'select_metric'
        ? tool.input
        : null
    },
  }
}
