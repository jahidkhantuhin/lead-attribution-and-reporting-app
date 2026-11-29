import type { Envelope, RecordSummary } from '~/types/api'

export function makeClient(
  overrides: Partial<RecordSummary> = {},
): RecordSummary {
  return {
    id: 1001,
    name: 'Example Client',
    email: 'client@example.test',
    ...overrides,
  }
}

export function envelope<T>(value: T): Envelope<T> {
  return { data: value }
}
