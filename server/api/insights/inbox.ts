import { z } from 'zod'
import {
  allowFindingsRequest,
  getFindings,
} from '../../insights/findings-service'
import {
  collectInbox,
  noteKinds,
  statuses,
  updateInboxItem,
} from '../../insights/inbox'
import { getInboxRepository } from '../../insights/mongo-inbox'
import {
  createConfiguredLeadDataProvider,
  resolveProviderMode,
} from '../../insights/providers'
import { date, idString } from '../../insights/schemas'

const scopeSchema = z.strictObject({ clientId: idString, locationId: idString })
const itemId = z.string().regex(/^[a-f0-9]{64}$/)
const commands = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('collect'),
    startDate: date,
    endDate: date,
  }),
  z.strictObject({ action: z.literal('claim'), id: itemId }),
  z.strictObject({
    action: z.literal('status'),
    id: itemId,
    status: z.enum(statuses),
  }),
  z.strictObject({
    action: z.literal('note'),
    id: itemId,
    note: z.enum(noteKinds),
  }),
])

export default defineLeadLensRoute(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const fail = (status: number, code: string, message: string) => {
    setResponseStatus(event, status)
    return { error: { code, message, requestId: event.context.requestId } }
  }
  const badInput = () =>
    fail(400, 'invalid-input', 'Check the Inbox selection and try again.')
  const unavailable = () =>
    fail(503, 'unavailable', 'The Leakage Inbox is temporarily unavailable.')
  const denied = () =>
    fail(403, 'forbidden', 'This Inbox action is outside your permitted scope.')
  const scope = scopeSchema.safeParse(getQuery(event))
  if (!scope.success) return badInput()
  const method = getMethod(event)
  if (method !== 'GET' && method !== 'POST') {
    setResponseHeader(event, 'Allow', 'GET, POST')
    return fail(405, 'method-not-allowed', 'Use GET or POST.')
  }
  let command: z.infer<typeof commands> | undefined
  if (method === 'POST') {
    const body = await readInsightsBody(event)
    if (!body.ok)
      return body.status === 413
        ? fail(413, 'body-too-large', 'The Inbox request is too large.')
        : badInput()
    const parsed = commands.safeParse(body.body)
    if (!parsed.success) return badInput()
    command = parsed.data
    if (command.action === 'collect') {
      const duration =
        Date.parse(command.endDate) - Date.parse(command.startDate)
      if (duration < 0 || duration >= 366 * 86_400_000) return badInput()
    }
  }

  const config = useRuntimeConfig(event)
  const provider = createConfiguredLeadDataProvider(config)
  if (!provider) return unavailable()
  const credential =
    getRequestHeader(event, 'authorization')?.match(/^Bearer (\S+)$/i)?.[1] ??
    null
  const session = await provider.authenticate(credential, scope.data)
  if (!session.ok) {
    if (session.reason === 'unauthenticated')
      return fail(401, 'unauthenticated', 'Sign in to open the Inbox.')
    return session.reason === 'forbidden' ? denied() : unavailable()
  }
  const mode = resolveProviderMode(config)
  if (!allowFindingsRequest(session.value, mode)) {
    setResponseHeader(event, 'Retry-After', 60)
    return fail(
      429,
      'rate-limit',
      'Too many Inbox requests. Try again shortly.',
    )
  }
  const repository = await getInboxRepository(
    mode === 'fixture',
    config.inboxMongoUri,
    config.inboxMongoDatabase,
  )
  if (!repository) return unavailable()
  const userId = session.value.userId
  const now = new Date().toISOString()
  if (command?.action === 'collect') {
    const { startDate, endDate } = command
    const result = await getFindings(provider, session.value, {
      ...scope.data,
      startDate,
      endDate,
    })
    if (!result.ok)
      return result.reason === 'forbidden' ? denied() : unavailable()
    await collectInbox(repository, result.value.findings, now)
  } else if (command) {
    const item = (await repository.list(scope.data)).find(
      ({ id }) => id === command.id,
    )
    if (!item) return fail(404, 'not-found', 'Inbox item unavailable.')
    if (item.owner && item.owner !== userId) return denied()
    const next = updateInboxItem(item, command, userId, now)
    if (!next || !(await repository.replace(next, item.revision)))
      return fail(
        409,
        'conflict',
        'This item changed or the action is unavailable. Reload and try again.',
      )
  }
  return {
    data: {
      items: await repository.list(scope.data),
      synthetic: mode === 'fixture',
      viewerId: userId,
    },
  }
})
