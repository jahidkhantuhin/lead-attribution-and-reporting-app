import axios, { isAxiosError } from 'axios'
import { createShowcaseApi } from '../../app/showcase/api'
import { createLeadDataProvider, type ReadUpstream } from './provider'

const timeoutMs = 5000

export function createFixtureProvider() {
  const { adapter } = createShowcaseApi()
  const api = axios.create({
    adapter,
    baseURL: 'https://showcase.example.test',
  })
  return createLeadDataProvider(async (path, params) => {
    try {
      const { data } = await api.get<unknown>(path, { params })
      return { ok: true, value: data }
    } catch (error) {
      return {
        ok: false,
        reason:
          isAxiosError(error) && error.response?.status === 404
            ? 'forbidden'
            : 'unavailable',
      }
    }
  }, true)
}

export function createLiveApiProvider(
  baseUrl: string,
  requestTimeoutMs = timeoutMs,
) {
  const base = new URL(baseUrl)
  const read: ReadUpstream = async (path, query, credential) => {
    const url = new URL(base.href.replace(/\/$/, '') + path)
    for (const [key, value] of Object.entries(query)) {
      if (Array.isArray(value)) {
        for (const entry of value) url.searchParams.append(key + '[]', entry)
      } else {
        url.searchParams.set(key, String(value))
      }
    }
    const signal = AbortSignal.timeout(requestTimeoutMs)
    let response: Response
    try {
      response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${credential}`,
        },
        redirect: 'error',
        signal,
      })
    } catch {
      return { ok: false, reason: signal.aborted ? 'timeout' : 'unavailable' }
    }
    if (response.status === 401) return { ok: false, reason: 'unauthenticated' }
    if (response.status === 403 || response.status === 404)
      return { ok: false, reason: 'forbidden' }
    if (!response.ok) return { ok: false, reason: 'unavailable' }
    try {
      const value: unknown = await response.json()
      return { ok: true, value }
    } catch {
      return {
        ok: false,
        reason: signal.aborted ? 'timeout' : 'invalid-response',
      }
    }
  }
  return createLeadDataProvider(read, false)
}

interface ProviderConfig {
  insightsDataMode: string
  insightsLiveScopeVerified: boolean
  public: { showcaseMode: boolean; apiBaseUrl: string }
}

export function resolveProviderMode(config: ProviderConfig) {
  const mode = config.public.showcaseMode ? 'fixture' : 'live'
  if (config.insightsDataMode !== 'auto' && config.insightsDataMode !== mode)
    throw new Error(
      'LEADLENS_INSIGHTS_PROVIDER: configured mode must match the application mode.',
    )
  if (typeof config.insightsLiveScopeVerified !== 'boolean')
    throw new Error('NUXT_INSIGHTS_LIVE_SCOPE_VERIFIED must be true or false.')
  return mode
}

export function createConfiguredLeadDataProvider(config: ProviderConfig) {
  if (resolveProviderMode(config) === 'fixture') return createFixtureProvider()
  return config.insightsLiveScopeVerified
    ? createLiveApiProvider(config.public.apiBaseUrl)
    : null
}
