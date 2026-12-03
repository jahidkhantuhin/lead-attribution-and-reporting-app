import { createHash } from 'node:crypto'
import type { ReportScope } from './domain'
import type { buildFindings } from './findings'

export const statuses = ['open', 'in-progress', 'resolved'] as const
export const noteKinds = [
  'evidence-reviewed',
  'follow-up-needed',
  'follow-up-complete',
] as const
export type Status = (typeof statuses)[number]
export interface InboxItem extends ReportScope {
  id: string
  findingId: string
  topic: 'bookings' | 'missedCalls' | 'scores'
  priority: number
  evidence: string
  owner: string | null
  status: Status
  notes: Array<{ kind: (typeof noteKinds)[number]; author: string; at: string }>
  createdAt: string
  updatedAt: string
  revision: number
}

export interface InboxRepository {
  list(scope: ReportScope): Promise<InboxItem[]>
  insert(item: InboxItem): Promise<void>
  replace(item: InboxItem, expectedRevision: number): Promise<boolean>
}

export function createMemoryInbox(): InboxRepository {
  const items = new Map<string, InboxItem>()
  return {
    async list(scope) {
      return [...items.values()]
        .filter(
          (item) =>
            item.clientId === scope.clientId &&
            item.locationId === scope.locationId,
        )
        .sort(
          (a, b) =>
            b.priority - a.priority || b.createdAt.localeCompare(a.createdAt),
        )
        .slice(0, 100)
        .map((item) => structuredClone(item))
    },
    async insert(item) {
      if (!items.has(item.id)) items.set(item.id, structuredClone(item))
    },
    async replace(item, expectedRevision) {
      const existing = items.get(item.id)
      if (
        !existing ||
        existing.clientId !== item.clientId ||
        existing.locationId !== item.locationId ||
        existing.revision !== expectedRevision
      )
        return false
      items.set(item.id, structuredClone(item))
      return true
    },
  }
}

export async function collectInbox(
  repository: InboxRepository,
  findings: ReturnType<typeof buildFindings>['findings'],
  now: string,
) {
  for (const finding of findings) {
    if (finding.type === 'leadVolume' || finding.limitedData) continue
    await repository.insert({
      ...finding.scope,
      id: createHash('sha256').update(finding.id).digest('hex'),
      findingId: finding.id,
      topic: finding.type,
      priority: finding.impact,
      evidence: finding.evidence.current.href,
      owner: null,
      status: 'open',
      notes: [],
      createdAt: now,
      updatedAt: now,
      revision: 0,
    })
  }
}

export type InboxAction =
  | { action: 'claim' }
  | { action: 'status'; status: Status }
  | { action: 'note'; note: (typeof noteKinds)[number] }

export function updateInboxItem(
  item: InboxItem,
  action: InboxAction,
  userId: string,
  now: string,
): InboxItem | null {
  const next = { ...item, updatedAt: now, revision: item.revision + 1 }
  if (action.action === 'claim') {
    if (item.owner || item.status === 'resolved') return null
    return { ...next, owner: userId }
  }
  if (item.owner !== userId) return null
  if (action.action === 'note') {
    if (item.notes.length >= 50) return null
    return {
      ...next,
      notes: [...item.notes, { kind: action.note, author: userId, at: now }],
    }
  }
  const allowed: Record<Status, Status> = {
    open: 'in-progress',
    'in-progress': 'resolved',
    resolved: 'open',
  }
  return action.status === allowed[item.status]
    ? { ...next, status: action.status }
    : null
}
