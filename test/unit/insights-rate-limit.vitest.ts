import { expect, it } from 'vitest'
import { allowFindingsRequest } from '../../server/insights/findings-service'

it('limits a verified principal and resets the window without crossing provider boundaries', () => {
  const user = {
    userId: 'rate-limit-test',
    roles: [],
    clientIds: ['1'],
    locationIds: ['1'],
  }
  for (let count = 0; count < 30; count++)
    expect(allowFindingsRequest(user, 'fixture', 1000)).toBe(true)
  expect(allowFindingsRequest(user, 'fixture', 60_999)).toBe(false)
  expect(allowFindingsRequest(user, 'live', 60_999)).toBe(true)
  expect(allowFindingsRequest(user, 'fixture', 61_000)).toBe(true)
})
