import { MongoClient, MongoServerError } from 'mongodb'
import {
  createMemoryInbox,
  type InboxItem,
  type InboxRepository,
} from './inbox'

const showcase = createMemoryInbox()
let connection: MongoClient | undefined
let repository: Promise<InboxRepository | null> | undefined

export function getInboxRepository(
  synthetic: boolean,
  uri: string,
  database: string,
) {
  if (synthetic) return Promise.resolve(showcase)
  if (!uri || !database) return Promise.resolve(null)
  repository ??= open(uri, database).catch(async () => {
    await connection?.close().catch(() => undefined)
    connection = undefined
    repository = undefined
    return null
  })
  return repository
}

async function open(uri: string, database: string): Promise<InboxRepository> {
  connection = new MongoClient(uri, {
    serverSelectionTimeoutMS: 3000,
    timeoutMS: 5000,
  })
  await connection.connect()
  const items = connection
    .db(database)
    .collection<InboxItem & { _id: string }>('leadlens_leakage_inbox')
  // MongoDB creates the unique _id index. The application uses the fingerprint as _id.
  await items.createIndex(
    { clientId: 1, locationId: 1, priority: -1, createdAt: -1 },
    { name: 'inbox_scope_priority_v1' },
  )
  return {
    async list(scope) {
      const rows = await items
        .find(scope, { projection: { _id: 0 } })
        .sort({ priority: -1, createdAt: -1 })
        .limit(100)
        .toArray()
      return rows
    },
    async insert(item) {
      try {
        await items.updateOne(
          { _id: item.id },
          { $setOnInsert: { ...item, _id: item.id } },
          { upsert: true },
        )
      } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000)
          throw error
      }
    },
    async replace(item, revision) {
      const result = await items.replaceOne(
        {
          _id: item.id,
          clientId: item.clientId,
          locationId: item.locationId,
          revision,
        },
        item,
      )
      return result.modifiedCount === 1
    },
  }
}
