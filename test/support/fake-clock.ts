import { afterEach, beforeEach, vi } from 'vitest'

export function useFakeClock(now: Date) {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(now)
  })
  afterEach(() => vi.useRealTimers())
}
