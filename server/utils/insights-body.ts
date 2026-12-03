import type { H3Event } from 'h3'

const maxBytes = 4096

export async function readInsightsBody(
  event: H3Event,
): Promise<{ ok: true; body: unknown } | { ok: false; status: 400 | 413 }> {
  const contentType = getRequestHeader(event, 'content-type')
    ?.split(';')[0]
    ?.trim()
    .toLowerCase()
  if (contentType !== 'application/json') return { ok: false, status: 400 }
  const declared = Number(getRequestHeader(event, 'content-length') ?? 0)
  if (declared > maxBytes) return { ok: false, status: 413 }
  const chunks: Buffer[] = []
  let length = 0
  try {
    for await (const chunk of event.node.req.iterator({
      destroyOnReturn: false,
    })) {
      if (!Buffer.isBuffer(chunk)) return { ok: false, status: 400 }
      length += chunk.byteLength
      if (length > maxBytes) return { ok: false, status: 413 }
      chunks.push(chunk)
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return { ok: true, body }
  } catch {
    return { ok: false, status: 400 }
  }
}
