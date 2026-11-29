import axios, { type AxiosAdapter } from 'axios'
import { describe, expect, it, vi } from 'vitest'
import { createServices } from '~/services/api'
import { loginRedirect, safeAuthRedirect } from '~/services/auth-routing'
import {
  nestedRecordMatchesClient,
  statusLabel,
} from '~/services/client-records'
import { validateRecordField } from '~/services/record-form'
import {
  canManageMember,
  memberRoles,
  validatePassword,
} from '~/services/team-member'

describe('auth and record policy helpers', () => {
  it('preserves a legitimate local destination and its filter query', () => {
    const path = '/reports/kpi?client=1001'
    expect(safeAuthRedirect(path, '/')).toBe(path)
    expect(loginRedirect(path)).toEqual({
      path: '/login',
      query: { redirect: path },
    })
  })

  it.each([null, 1001, 'https://example.test/reports/kpi', '/login'])(
    'falls back for the unsupported post-login target %s',
    (target) => {
      expect(safeAuthRedirect(target, '/')).toBe('/')
    },
  )

  const member = {
    id: 1001,
    first_name: 'Example',
    last_name: 'Member',
    role: [{ name: 'admin' }],
  }
  it('normalizes object roles and reserves admin management for super admins', () => {
    expect(memberRoles(member)).toEqual(['admin'])
    expect(canManageMember(member, ['manager'])).toBe(false)
    expect(canManageMember(member, ['super admin'])).toBe(true)
  })

  it('requires a password with eight characters and all four character classes', () => {
    expect(validatePassword('Example9!')).toBe(true)
    expect(validatePassword('Example99')).toBeTypeOf('string')
  })

  it.each([
    { record: { id: 1001, client: { id: 1002 } }, matches: true },
    {
      record: { id: 1001, client_id: 1003, client: { id: 1002 } },
      matches: false,
    },
    { record: { id: 1001, client_id: null }, matches: false },
  ])('checks nested ownership for $record', ({ record, matches }) => {
    expect(nestedRecordMatchesClient(record, '1002')).toBe(matches)
  })
})

describe('record input and API mapping', () => {
  it('trims email input before validating and rejects bad syntax', () => {
    const field = {
      key: 'email',
      label: 'Email',
      required: true,
      type: 'email',
    } as const
    expect(validateRecordField(field, ' example@example.test ')).toBe(true)
    expect(validateRecordField(field, 'example')).toBe('Enter a valid email')
    expect(validateRecordField(field, null)).toBe('Email is required')
  })

  it('formats underscore-delimited statuses for display', () => {
    expect(statusLabel('paying_client')).toBe('paying client')
  })

  it('passes KPI filter fields through to the client-specific endpoint', async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) => ({
      config,
      data: { data: {} },
      headers: {},
      status: 200,
      statusText: 'OK',
    }))
    const filters = {
      client_id: 1001,
      type: 'daily',
      location_ids: [1002, 1003],
    }
    await createServices(axios.create({ adapter })).reports.kpi(filters)

    expect(adapter).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'get',
        url: '/clients/1001/kpi',
        params: filters,
      }),
    )
  })
})
