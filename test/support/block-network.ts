import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'

export const mockServer = setupServer()
const unexpectedRequests: string[] = []

beforeAll(() => {
  mockServer.listen({
    onUnhandledFrame({ frame }) {
      unexpectedRequests.push(frame.protocol)
      throw new Error(`Unmocked ${frame.protocol} request`)
    },
  })
})

afterEach(() => {
  mockServer.resetHandlers()
  expect(unexpectedRequests.splice(0), 'Unmocked HTTP requests').toEqual([])
})

afterAll(() => mockServer.close())
