import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

export const organization =
  import.meta.env.VITE_PLANNER_USAGETAP_ORG_ID?.trim() ??
  'bc29c8b5-18cd-41b9-93d1-91cd89206ed7'
export const endpoint =
  'https://api.usagetap.com/v1/customer-signup/' + organization
export const week = 7 * 86400000

const request = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('remember'),
    token: z.string().regex(/^[\w-]{43}$/),
    expires_at: z.string().datetime(),
  }),
  z.object({
    action: z.enum(['renew_gateway', 'renew_embed', 'sign_out_gateway']),
    sessionId: z.uuid(),
  }),
])

export type SessionRequest = z.infer<typeof request>

export const plannerSession = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => request.parse(input))
  .handler(async ({ data }) => {
    const { handleSession } = await import('#/server/planner-session')
    return handleSession(data)
  })
