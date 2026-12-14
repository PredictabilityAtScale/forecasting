import { aiTurn, plannerInstructions } from './engine.mjs'

const id = import.meta.env.VITE_PLANNER_USAGETAP_ORG_ID?.trim()
export const origin = 'https://usagetap.com'
export const signup =
  id && /^[a-zA-Z0-9_-]+$/.test(id) ? origin + '/signup/embed/' + id : ''
export type Login = { token: string; expires_at: string }

export function readLogin(
  event: MessageEvent,
  source: Window | null,
): Login | null {
  if (
    !source ||
    event.source !== source ||
    event.origin !== origin ||
    event.data?.type !== 'usagetap.customerSignup.gatewayLogin'
  )
    return null
  const login = event.data.login
  if (
    typeof login?.token !== 'string' ||
    !/^[\w-]{43}$/.test(login.token) ||
    !(Date.parse(login.expires_at) > Date.now())
  )
    return null
  return { token: login.token, expires_at: login.expires_at }
}

async function account(login: Login, action: string, signal: AbortSignal) {
  const response = await fetch(
    'https://api.usagetap.com/v1/customer-signup/' + id,
    {
      method: 'POST',
      signal,
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        Accept: 'application/vnd.usagetap.v1+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action, token: login.token }),
    },
  )
  if (response.status === 401 || response.status === 404)
    throw new Error('Session expired. Sign in again.')
  if (!response.ok)
    throw new Error('Could not reach your AI account. Please retry.')
  return response
}

export async function signOut(login: Login) {
  await account(login, 'sign_out_gateway', AbortSignal.timeout(15000))
}

export async function ask(login: Login, context: string, signal: AbortSignal) {
  const renewal = await account(
    login,
    'renew_gateway',
    AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  )
  const access = (await renewal.json()).data
  if (!access?.token || !(Date.parse(access.expires_at) > Date.now()))
    throw new Error('Session expired. Sign in again.')
  const response = await fetch(
    'https://gateway.usagetap.com/v1/chat/completions',
    {
      method: 'POST',
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + access.token,
      },
      body: JSON.stringify({
        model: 'usagetap/standard',
        max_completion_tokens: 3000,
        messages: [
          { role: 'system', content: plannerInstructions },
          { role: 'user', content: context },
        ],
      }),
    },
  )
  if (response.status === 402)
    throw new Error('Check your AI credit before trying again.')
  if (response.status === 429)
    throw new Error('Too many requests. Please wait a moment.')
  if (!response.ok)
    throw new Error('AI coaching is unavailable. Your answer is still here.')
  try {
    return aiTurn((await response.json()).choices[0].message.content, context)
  } catch {
    throw new Error('Incomplete AI response. Your plan is unchanged.')
  }
}
