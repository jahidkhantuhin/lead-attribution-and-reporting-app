import { FunctionCallingConfigMode, GoogleGenAI } from '@google/genai'
import type { AskModel } from './ask'
import type { LlmClient } from './performance-brief'

export function createGemini(
  apiKey: string,
  model: string,
): { brief: LlmClient; ask: AskModel } {
  const client = new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { timeout: 3500, retryOptions: { attempts: 1 } },
  })
  return {
    brief: {
      async selectFocus(findings) {
        const contents = JSON.stringify(findings)
        if (contents.length > 1024) return null
        const response = await client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction:
              'LEADLENS_GEMINI_BRIEF: rank the provided findings. Return each zero-based index exactly once and choose the metric or coverage review focus.',
            maxOutputTokens: 256,
            responseMimeType: 'application/json',
            responseJsonSchema: {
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
            },
          },
        })
        if (response.candidates?.[0]?.finishReason !== 'STOP' || !response.text)
          return null
        return JSON.parse(response.text) as unknown
      },
    },
    ask: {
      async select(phrase) {
        const response = await client.models.generateContent({
          model,
          contents: phrase,
          config: {
            systemInstruction:
              'LEADLENS_GEMINI_ASK: select the catalog metric matching the supplied phrase.',
            maxOutputTokens: 128,
            automaticFunctionCalling: { disable: true },
            toolConfig: {
              functionCallingConfig: {
                mode: FunctionCallingConfigMode.ANY,
                allowedFunctionNames: ['select_metric'],
              },
            },
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'select_metric',
                    description: 'Select a LeadLens catalog metric.',
                    parametersJsonSchema: {
                      type: 'object',
                      required: ['metric'],
                      additionalProperties: false,
                      properties: {
                        metric: {
                          type: 'string',
                          enum: [
                            'leadVolume',
                            'bookings',
                            'missedCalls',
                            'scores',
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            ],
          },
        })
        const calls = response.functionCalls
        return response.candidates?.[0]?.finishReason === 'STOP' &&
          calls?.length === 1 &&
          calls[0]?.name === 'select_metric'
          ? calls[0].args
          : null
      },
    },
  }
}
