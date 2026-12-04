import { expect, test } from './fixtures'

test('rejects cross-origin insights requests without enabling CORS', async ({
  request,
}) => {
  const response = await request.get('/api/insights/findings', {
    headers: {
      Origin: 'https://other.example.test',
      'Sec-Fetch-Site': 'cross-site',
    },
  })
  expect(response.status()).toBe(403)
  expect(response.headers()['access-control-allow-origin']).toBeUndefined()
  expect(response.headers()['cache-control']).toBe('private, no-store')
  expect(response.headers()['x-frame-options']).toBe('DENY')
  expect(await response.json()).toMatchObject({
    error: {
      code: 'forbidden-origin',
      requestId: response.headers()['x-request-id'],
    },
  })
})

test('rejects oversized and malformed JSON before processing insights actions', async ({
  request,
}) => {
  const headers = { 'Content-Type': 'application/json' }
  const large = await request.post('/api/insights/ask', {
    headers,
    data: JSON.stringify({ question: 'x'.repeat(4096) }),
  })
  expect(large.status()).toBe(413)
  expect(await large.json()).toMatchObject({
    error: { code: 'body-too-large', requestId: expect.any(String) },
  })
  const malformed = await request.post(
    '/api/insights/inbox?clientId=1&locationId=1',
    { headers, data: '{"action":' },
  )
  expect(malformed.status()).toBe(400)
  expect(await malformed.json()).toMatchObject({
    error: { code: 'invalid-input' },
  })
})
