import { z } from 'zod'

export const idString = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/)
export const id = z
  .union([idString, z.number().int().nonnegative()])
  .transform(String)

export const date = z.iso.date()
const count = z.number().int().nonnegative().nullish().catch(null)
const name = z.string().nullish().catch(null)
const role = z.union([z.string(), z.array(z.object({ name: z.string() }))])
const identity = z.object({ id, role: role.nullish() })

export const session = z.object({
  data: z.union([
    identity.extend({ scope: z.array(z.string()) }),
    z.object({ data: identity, scope: z.array(z.string()) }),
  ]),
})

export const directory = z.object({
  data: z.object({
    result: z.array(z.object({ id })),
    pagination: z.object({
      current_page: z.number().int().positive(),
      total: z.number().int().nonnegative(),
    }),
  }),
})

export const kpi = z.object({
  data: z.object({
    client: z.object({ id, name }),
    locations: z.array(z.object({ id, name })),
    date: z.object({ date_start: date, date_end: date }),
    summary: z
      .array(
        z.object({
          date,
          total_leads: count,
          total_booked: count,
          total_not_booked: count,
          total_missed: count,
          total_not_scored: count,
        }),
      )
      .nullish()
      .catch(null),
  }),
})

const timestamp = z.iso.datetime({ offset: true }).nullish().catch(null)
const lead = z.object({
  id: id.nullish().catch(null),
  call_start: timestamp,
  chat_date: timestamp,
  date: timestamp,
  score: z
    .object({ booked_appointment: z.enum(['yes', 'no']).nullish() })
    .nullish()
    .catch(null),
})

export const attribution = z.object({
  data: z.object({
    id,
    cache: z
      .object({
        created_at: timestamp,
        cache: z.object({ created_at: timestamp }).nullish(),
      })
      .nullish()
      .catch(null),
    locations: z.array(
      z.object({
        location: z.object({ id }),
        date_start: date,
        date_end: date,
        details: z
          .object({
            calls: z.array(lead).nullish().catch(null),
            chats: z.array(lead).nullish().catch(null),
            emails: z.array(lead).nullish().catch(null),
            facebook_leads: z.array(lead).nullish().catch(null),
          })
          .nullish()
          .catch(null),
      }),
    ),
  }),
})
