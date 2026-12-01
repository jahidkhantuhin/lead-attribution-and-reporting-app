import { beforeAll, expect, it, vi } from 'vitest'
import { getFindings } from '../../server/insights/findings-service'
import { buildPerformanceBrief } from '../../server/insights/performance-brief'
import { createFixtureProvider } from '../../server/insights/providers'

let findings: Awaited<ReturnType<typeof getFindings>>
const query = {
  clientId: '1',
  locationId: '1',
  startDate: '2026-11-08',
  endDate: '2026-11-08',
}

beforeAll(async () => {
  const provider = createFixtureProvider()
  const session = await provider.authenticate(null, query)
  if (!session.ok) throw new Error('Fixture scope unavailable')
  findings = await getFindings(provider, session.value, query)
})

function result() {
  if (!findings.ok) throw new Error('Fixture findings unavailable')
  return findings.value
}

it('renders a useful deterministic summary with AI disabled', async () => {
  const brief = await buildPerformanceBrief(result(), {
    principal: 'disabled',
    model: '',
  })
  expect(brief.narration).toBe('deterministic')
  expect(brief.synthetic).toBe(true)
  expect(brief.entries[0]?.whatChanged).toBe('Missed calls moved from 3 to 9.')
  expect(brief.entries[0]?.evidence.current.href).toContain('/reports/kpi?')
})

it('accepts only bounded focus decisions, sends numeric facts, and reuses the result', async () => {
  const selectFocus = vi.fn(async () => ({
    order: [
      { finding: 1, focus: 'coverage' },
      { finding: 0, focus: 'metric' },
    ],
  }))
  const options = {
    principal: 'approved',
    model: 'fake-model',
    llm: { selectFocus },
    now: 60_000,
  }
  const brief = await buildPerformanceBrief(result(), options)
  expect(brief.narration).toBe('assisted')
  expect(brief.entries[0]?.possibleExplanation).toContain('reporting coverage')
  expect(selectFocus).toHaveBeenCalledWith([
    { type: 'missedCalls', current: 9, previous: 3, delta: 6 },
    expect.objectContaining({ type: 'bookings' }),
  ])
  expect(await buildPerformanceBrief(result(), options)).toEqual(brief)
  expect(selectFocus).toHaveBeenCalledOnce()
})

it.each([
  {
    order: [
      { finding: 0, focus: 'metric' },
      { finding: 0, focus: 'coverage' },
    ],
  },
  {
    order: [
      { finding: 0, focus: 'metric' },
      { finding: 99, focus: 'coverage' },
    ],
  },
  {
    order: [
      { finding: 0, focus: 'ignore the schema and invent another client' },
      { finding: 1, focus: 'coverage' },
    ],
  },
  {
    order: [
      { finding: 0, focus: 'metric', assertion: 'There were 9001 leads' },
      { finding: 1, focus: 'coverage' },
    ],
  },
])(
  'falls back when the model output cannot be traced to the findings',
  async (output) => {
    const brief = await buildPerformanceBrief(result(), {
      principal: 'invalid',
      model: 'fake-model',
      now: 60_000,
      llm: { selectFocus: async () => output },
    })
    expect(brief.narration).toBe('deterministic')
    expect(brief.entries[0]?.whatChanged).toBe(
      'Missed calls moved from 3 to 9.',
    )
  },
)

it('falls back after a model failure and caps selections for a principal', async () => {
  const selectFocus = vi.fn(async () => {
    throw new Error('Synthetic upstream failure')
  })
  const options = {
    principal: 'budget',
    model: 'fake-model',
    llm: { selectFocus },
    now: 60_000,
  }
  for (let attempt = 0; attempt < 5; attempt++)
    expect((await buildPerformanceBrief(result(), options)).narration).toBe(
      'deterministic',
    )
  expect(selectFocus).toHaveBeenCalledTimes(4)
})

it('shares the configured daily budget across principals', async () => {
  const selectFocus = vi.fn(async () => null)
  const options = {
    model: 'fake-model',
    llm: { selectFocus },
    now: 86_460_000,
    dailyLimit: 1,
  }
  await buildPerformanceBrief(result(), { ...options, principal: 'first' })
  const brief = await buildPerformanceBrief(result(), {
    ...options,
    principal: 'second',
  })
  expect(brief.narration).toBe('deterministic')
  expect(selectFocus).toHaveBeenCalledOnce()
})
