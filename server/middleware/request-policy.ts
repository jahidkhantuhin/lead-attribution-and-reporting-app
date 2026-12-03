export default defineEventHandler((event) => {
  if (!getRequestPath(event).startsWith('/api/insights/')) return
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'X-Frame-Options', 'DENY')
  const site = getRequestHeader(event, 'sec-fetch-site')
  const origin = getRequestHeader(event, 'origin')
  const url = origin ? URL.parse(origin) : null
  const crossOrigin =
    origin &&
    (!url ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.host !== getRequestHost(event).toLowerCase() ||
      url.origin !== origin)
  if (site === 'cross-site' || site === 'same-site' || crossOrigin) {
    setResponseStatus(event, 403)
    return {
      error: {
        code: 'forbidden-origin',
        message: 'Use LeadLens from its own origin.',
        requestId: event.context.requestId,
      },
    }
  }
  if ((getRequestHeader(event, 'authorization')?.length ?? 0) > 4103) {
    setResponseStatus(event, 400)
    return {
      error: {
        code: 'invalid-authorization',
        message: 'The authorization header is invalid.',
        requestId: event.context.requestId,
      },
    }
  }
})
