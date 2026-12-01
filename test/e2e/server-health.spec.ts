import { expect, test } from './fixtures'

test('serves a minimal uncached health response with a fresh request ID', async ({
  request,
}) => {
  const first = await request.get('/healthz', {
    headers: { 'X-Request-Id': 'untrusted' },
  })
  const second = await request.get('/healthz')

  expect(first.status()).toBe(200)
  expect(await first.json()).toEqual({ status: 'ok' })
  expect(first.headers()['cache-control']).toBe('no-store')
  const requestId = first.headers()['x-request-id']
  expect(requestId).toMatch(/^[a-f0-9-]{36}$/)
  expect(second.headers()['x-request-id']).toMatch(/^[a-f0-9-]{36}$/)
  expect(second.headers()['x-request-id']).not.toBe(requestId)
})
