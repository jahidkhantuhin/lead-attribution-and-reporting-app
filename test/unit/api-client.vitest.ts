import { AxiosError, type AxiosAdapter } from 'axios'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { createAuthService } from '~/services/auth'
import { createApiClient } from '~/services/client'
import { mockServer } from '../support/block-network'

const baseURL = 'https://api.example.test/v1'

function connect(url = baseURL) {
  const onUnauthorized = vi.fn()
  const accessToken = vi.fn(() => 'example-token')
  return {
    api: createApiClient({ baseURL: url, onUnauthorized, accessToken }),
    accessToken,
    onUnauthorized,
  }
}

describe('connected request configuration', () => {
  it('resolves relative paths under the configured base and adds the session header', async () => {
    mockServer.use(
      http.get(baseURL + '/users', ({ request }) =>
        HttpResponse.json({
          authorization: request.headers.get('authorization'),
        }),
      ),
    )
    const { api } = connect()
    const response = await api.get('/users')
    expect(response.data).toEqual({ authorization: 'Bearer example-token' })
    expect(response.config).toMatchObject({
      withCredentials: true,
      withXSRFToken: true,
    })
  })

  it('preserves an explicit authorization header on a connected API request', async () => {
    mockServer.use(
      http.get(baseURL + '/users', ({ request }) =>
        HttpResponse.json({
          authorization: request.headers.get('authorization'),
        }),
      ),
    )
    const { api } = connect()
    const response = await api.get('/users', {
      headers: { Authorization: 'Bearer example-explicit' },
    })
    expect(response.data).toEqual({ authorization: 'Bearer example-explicit' })
  })

  it('turns off ambient credentials for an alternate synthetic origin', async () => {
    const external = 'https://other.example.test/status'
    mockServer.use(
      http.get(external, ({ request }) =>
        HttpResponse.json({
          authorization: request.headers.get('authorization'),
        }),
      ),
    )
    const { api, accessToken } = connect()
    const response = await api.get(external)
    expect(response.data).toEqual({ authorization: null })
    expect(response.config).toMatchObject({
      withCredentials: false,
      withXSRFToken: false,
    })
    expect(accessToken).not.toHaveBeenCalled()
  })

  it('rejects a missing API base before transport is called', async () => {
    const { api } = connect('')
    const adapter = vi.fn<AxiosAdapter>()
    await expect(api.get('/users', { adapter })).rejects.toThrow(
      'Connected API URL is missing',
    )
    expect(adapter).not.toHaveBeenCalled()
  })
})

describe('HTTP errors and timeout policy', () => {
  it.each([
    { endpoint: '/users', status: 401, clearsSession: true },
    { endpoint: '/user?noswal', status: 401, clearsSession: false },
    { endpoint: '/users', status: 503, clearsSession: false },
  ])(
    'preserves $status for $endpoint and attempts the request once',
    async ({ endpoint, status, clearsSession }) => {
      const received = vi.fn()
      mockServer.use(
        http.get(baseURL + endpoint.split('?')[0], () => {
          received()
          return HttpResponse.json({ message: 'Synthetic error' }, { status })
        }),
      )
      const { api, onUnauthorized } = connect()
      await expect(api.get(endpoint)).rejects.toMatchObject({
        response: { status, data: { message: 'Synthetic error' } },
      })
      expect(received).toHaveBeenCalledTimes(1)
      expect(onUnauthorized).toHaveBeenCalledTimes(clearsSession ? 1 : 0)
    },
  )

  it('invokes the unauthorized callback when the caller accepts a 401 response', async () => {
    mockServer.use(
      http.get(
        baseURL + '/users',
        () => new HttpResponse(null, { status: 401 }),
      ),
    )
    const { api, onUnauthorized } = connect()
    await expect(
      api.get('/users', { validateStatus: (status) => status === 401 }),
    ).resolves.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('forwards a caller timeout and propagates the transport error without retrying', async () => {
    const { api, onUnauthorized } = connect()
    expect(api.defaults.timeout).toBe(0)
    const adapter = vi.fn<AxiosAdapter>(async (config) => {
      throw new AxiosError('Synthetic timeout', AxiosError.ECONNABORTED, config)
    })
    await expect(
      api.get('/users', { timeout: 50, adapter }),
    ).rejects.toMatchObject({
      code: AxiosError.ECONNABORTED,
      config: { timeout: 50 },
    })
    expect(adapter).toHaveBeenCalledOnce()
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})

it('requests a CSRF cookie before login and then reads the connected session', async () => {
  const calls: string[] = []
  const credentials = { email: 'member@example.test', password: 'Example9!' }
  mockServer.use(
    http.get(baseURL + '/sanctum/csrf-cookie', () => {
      calls.push('csrf')
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(baseURL + '/login', async ({ request }) => {
      calls.push('login')
      expect(await request.json()).toEqual(credentials)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(baseURL + '/user', ({ request }) => {
      calls.push('user')
      expect(new URL(request.url).searchParams.has('noswal')).toBe(true)
      return HttpResponse.json({ data: { id: 1001, scope: ['view reports'] } })
    }),
  )
  const { api } = connect()
  await expect(createAuthService(api).login(credentials)).resolves.toEqual({
    id: 1001,
    scope: ['view reports'],
  })
  expect(calls).toEqual(['csrf', 'login', 'user'])
})
