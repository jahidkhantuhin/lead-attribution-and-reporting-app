import { expect, test as base } from '@playwright/test'
import { http, passthrough } from 'msw'
import { setupServer } from 'msw/node'

export const test = base.extend<{ blockExternalRequests: undefined }>({
  blockExternalRequests: [
    async ({ context, baseURL }, use) => {
      if (!baseURL) throw new Error('A local Playwright base URL is required')
      const app = new URL(baseURL)
      const unexpectedRequests: string[] = []
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin === app.origin) {
          await route.continue()
          return
        }
        unexpectedRequests.push(`${url.origin}${url.pathname}`)
        await route.abort()
      })
      await context.routeWebSocket(
        (url) => url.host !== app.host,
        async (socket) => {
          const url = new URL(socket.url())
          unexpectedRequests.push(`${url.origin}${url.pathname}`)
          await socket.close()
        },
      )
      const nodeRequests = setupServer(
        http.all(`${app.origin}/*`, () => passthrough()),
      )
      nodeRequests.listen({
        onUnhandledFrame({ frame }) {
          unexpectedRequests.push(frame.protocol)
          throw new Error(`Unexpected external ${frame.protocol} request`)
        },
      })
      try {
        await use(undefined)
      } finally {
        nodeRequests.close()
      }
      expect(unexpectedRequests, 'Unexpected external requests').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
