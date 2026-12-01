import type { EventHandlerRequest, H3Event } from 'h3'

export function defineLeadLensRoute<T>(
  handler: (event: H3Event<EventHandlerRequest>) => T | Promise<T>,
) {
  return defineEventHandler(async (event) => {
    try {
      return await handler(event)
    } catch {
      const requestId: unknown = event.context.requestId
      console.error(
        JSON.stringify({ event: 'leadlens.route_error', requestId }),
      )
      setResponseStatus(event, 500)
      return {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'The request could not be completed.',
          requestId,
        },
      }
    }
  })
}
