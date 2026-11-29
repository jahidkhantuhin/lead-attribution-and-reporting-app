import { http, HttpResponse } from 'msw'
import { expect, it } from 'vitest'
import { mockServer } from '../support/block-network'
import { envelope, makeClient } from '../support/factories'

it('serves a synthetic fixture through a test-local HTTP handler', async () => {
  const endpoint = 'https://api.example.test/clients/1001'
  const body = envelope(makeClient())
  mockServer.use(http.get(endpoint, () => HttpResponse.json(body)))

  const response = await fetch(endpoint)

  expect(response.status).toBe(200)
  await expect(response.json()).resolves.toEqual(body)
})
