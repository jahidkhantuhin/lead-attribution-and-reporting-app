import { expect, it } from 'vitest'
import {
  createMemoryInbox,
  updateInboxItem,
  type InboxItem,
} from '../../server/insights/inbox'

it('deduplicates fingerprints and allows only one concurrent scoped owner update', async () => {
  const repository = createMemoryInbox()
  const scope = { clientId: '1', locationId: '1' }
  const now = '2026-11-08T12:00:00Z'
  const item: InboxItem = {
    ...scope,
    id: 'fingerprint',
    topic: 'missedCalls',
    status: 'open',
    owner: null,
    findingId: 'finding',
    priority: 2,
    evidence: '/reports/kpi',
    revision: 0,
    createdAt: now,
    updatedAt: now,
    notes: [],
  }
  await Promise.all([repository.insert(item), repository.insert(item)])
  expect(await repository.list(scope)).toHaveLength(1)
  expect(await repository.list({ ...scope, clientId: '2' })).toEqual([])
  expect(await repository.replace({ ...item, clientId: '2' }, 0)).toBe(false)
  const claim = updateInboxItem(item, { action: 'claim' }, '1', now)!
  const competitor = updateInboxItem(item, { action: 'claim' }, '2', now)!
  expect(
    await Promise.all([
      repository.replace(claim, 0),
      repository.replace(competitor, 0),
    ]),
  ).toEqual([true, false])
  expect(
    updateInboxItem(
      claim,
      { action: 'note', note: 'evidence-reviewed' },
      '2',
      now,
    ),
  ).toBeNull()
  expect(
    updateInboxItem(claim, { action: 'status', status: 'resolved' }, '1', now),
  ).toBeNull()
})
