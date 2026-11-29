import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionStore } from '~/stores/session'
import { useUsersStore } from '~/stores/users'
import { useWorkspaceStore } from '~/stores/workspace'
import type { Listing, UserRecord } from '~/types/api'
import { envelope } from '../support/factories'

const member = {
  id: 1001,
  first_name: 'Example',
  last_name: 'Analyst',
  role: [{ name: 'analyst' }],
}
const pagination = { current_page: 2, per_page: 20, total: 21 }
const listResponse = (result: UserRecord[], total = pagination.total) => ({
  data: envelope<Listing<UserRecord>>({
    result,
    pagination: { ...pagination, total },
  }),
})

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.unstubAllGlobals())

function mockUsers(users: Record<string, unknown>) {
  vi.stubGlobal('useNuxtApp', () => ({ $services: { users } }))
}

describe('users store', () => {
  it('currently allows an older list request to overwrite a newer result (known discrepancy)', async () => {
    const first = Promise.withResolvers<ReturnType<typeof listResponse>>()
    const second = Promise.withResolvers<ReturnType<typeof listResponse>>()
    const newerMember = { ...member, id: 1002 }
    mockUsers({
      list: vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise),
    })
    const store = useUsersStore()
    const older = store.fetchUsers({ page: 1 })
    const newer = store.fetchUsers({ page: 2 })
    second.resolve(listResponse([newerMember]))
    await newer
    expect(store.users).toEqual([newerMember])
    expect(store.fetchLoading).toBe(false)
    first.resolve(listResponse([member]))
    await older
    expect(store.users).toEqual([member])
  })

  it('reports loading until the list resolves and then updates rows and pagination', async () => {
    const pending = Promise.withResolvers<ReturnType<typeof listResponse>>()
    const list = vi.fn(() => pending.promise)
    mockUsers({ list })
    const store = useUsersStore()
    const request = store.fetchUsers({ page: 2 })
    expect(store.fetchLoading).toBe(true)
    expect(list).toHaveBeenCalledWith({ page: 2 })
    pending.resolve(listResponse([member]))
    await request
    expect(store.usersWithFullName).toEqual([
      { ...member, full_name: 'Example Analyst' },
    ])
    expect(store.pagination).toEqual(pagination)
    expect(store.fetchLoading).toBe(false)
  })

  it('replaces previous rows with an empty result', async () => {
    const list = vi.fn().mockResolvedValue(listResponse([], 0))
    mockUsers({ list })
    const store = useUsersStore()
    store.users = [member]
    await store.fetchUsers()
    expect(store.users).toEqual([])
    expect(store.pagination.total).toBe(0)
    expect(store.fetchLoading).toBe(false)
  })

  it('preserves prior rows and clears loading when the list request rejects', async () => {
    const error = new Error('Synthetic list failure')
    mockUsers({ list: vi.fn().mockRejectedValue(error) })
    const store = useUsersStore()
    store.users = [member]
    store.pagination = { ...pagination }
    await expect(store.fetchUsers()).rejects.toBe(error)
    expect(store.users).toEqual([member])
    expect(store.pagination).toEqual(pagination)
    expect(store.fetchLoading).toBe(false)
  })

  it('sets the selected record and returns its envelope after fetching details', async () => {
    const data = envelope(member)
    const byId = vi.fn().mockResolvedValue({ data })
    mockUsers({ byId })
    const store = useUsersStore()
    const request = store.fetchSingle(1001)
    expect(store.singleFetchLoading).toBe(true)
    await expect(request).resolves.toEqual(data)
    expect(byId).toHaveBeenCalledWith(1001)
    expect(store.selected).toEqual(member)
    expect(store.singleFetchLoading).toBe(false)
  })

  it.each([
    {
      method: 'create',
      action: 'createUser',
      flag: 'createLoading',
      input: member,
    },
    {
      method: 'update',
      action: 'updateUser',
      flag: 'updateLoading',
      input: member,
    },
    {
      method: 'remove',
      action: 'deleteUser',
      flag: 'deleteLoading',
      input: 1001,
    },
  ] as const)(
    'clears $flag after a rejected $method',
    async ({ method, action, flag, input }) => {
      const error = new Error('Synthetic write failure')
      const call = vi.fn().mockRejectedValue(error)
      mockUsers({ [method]: call })
      const store = useUsersStore()
      const request =
        action === 'deleteUser' ? store.deleteUser(input) : store[action](input)
      expect(store[flag]).toBe(true)
      await expect(request).rejects.toBe(error)
      expect(call).toHaveBeenCalledWith(input)
      expect(store[flag]).toBe(false)
    },
  )
})

describe('session and workspace state', () => {
  it('reads nested roles and scopes and clears active session state', () => {
    const session = useSessionStore()
    session.setUser({ data: member, scope: ['view reports'] })
    session.accessToken = 'example-token'
    expect(session.authenticatedUser).toEqual(member)
    expect(session.roles).toEqual(['analyst'])
    expect(session.isAllowed('view reports')).toBe(true)
    expect(session.isAllowed('delete user')).toBe(false)
    session.clear()
    expect(session.isAuthenticated).toBe(false)
    expect(session.accessToken).toBeNull()
    expect(session.permissions).toEqual([])
  })

  it('keeps session and workspace state within the current Pinia instance', () => {
    const session = useSessionStore()
    const workspace = useWorkspaceStore()
    session.setUser(member)
    workspace.setPageHeading({
      pageTitle: 'Example report',
      breadcrumbs: [
        { text: 'Home', to: '/' },
        { text: 'Reports', to: '/reports', exact: false },
      ],
    })
    expect(workspace.breadcrumbs.map(({ exact }) => exact)).toEqual([
      true,
      false,
    ])
    const freshPinia = createPinia()
    expect(useSessionStore(freshPinia).authenticatedUser).toBeNull()
    expect(useWorkspaceStore(freshPinia).pageTitle).toBe('')
    expect(useWorkspaceStore(freshPinia).breadcrumbs).toEqual([])
  })
})
