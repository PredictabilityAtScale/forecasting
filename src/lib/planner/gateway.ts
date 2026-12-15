import { aiTurn, PlannerReplyError } from './engine.mjs'
import plannerRequest from './planner-request.json' with { type: 'json' }
import { endpoint, organization as id, plannerSession, week } from './remember'

export const origin = 'https://usagetap.com'
export const signup = /^[a-zA-Z0-9_-]{1,100}$/.test(id)
  ? origin + '/signup/embed/' + id
  : ''
type DirectLogin = { token: string; expires_at: string }
type Remembered = { sessionId: string; expires_at: string }
export type Login = DirectLogin | Remembered
export const markerKey = 'focusedobjective.planner.session.' + id

// Only a non-authorizing tab identifier and expiry are visible to page scripts.
export function restoreLogin(): Remembered | null {
  if (!signup) return null
  try {
    const saved = JSON.parse(localStorage.getItem(markerKey) ?? 'null')
    if (!saved) return null
    const remaining = Date.parse(saved.expires_at) - Date.now()
    if (
      typeof saved.sessionId === 'string' &&
      /^[0-9a-f-]{36}$/.test(saved.sessionId) &&
      remaining > 0 &&
      remaining <= week + 60000
    )
      return { sessionId: saved.sessionId, expires_at: saved.expires_at }
    localStorage.removeItem(markerKey)
  } catch {
    /* Storage may be disabled. */
  }
  return null
}

export async function rememberLogin(login: DirectLogin): Promise<Remembered> {
  const result = await plannerSession({
    data: { action: 'remember', ...login },
  })
  if (!result.sessionId || !result.expires_at)
    throw new Error('Could not remember login')
  const marker = { sessionId: result.sessionId, expires_at: result.expires_at }
  localStorage.setItem(markerKey, JSON.stringify(marker))
  return marker
}

export function forgetLogin(login: Login) {
  if ('sessionId' in login && restoreLogin()?.sessionId === login.sessionId) {
    try {
      localStorage.removeItem(markerKey)
    } catch {
      /* Storage unavailable. */
    }
  }
}

// Check only after an explicit sign-in request. An unapproved frame would
// otherwise be blocked by frame-ancestors without a usable error in the UI.
export async function signupAvailable(parent: string, signal: AbortSignal) {
  if (!signup) return false
  const response = await fetch(endpoint, {
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    headers: { Accept: 'application/vnd.usagetap.v1+json' },
  })
  if (!response.ok) return false
  const { data } = await response.json()
  return (
    data?.gatewayEnabled === true &&
    typeof data.origin === 'string' &&
    data.origin.split(';').some((entry: string) => entry.trim() === parent)
  )
}

export function readLogin(
  event: MessageEvent,
  source: Window | null,
): DirectLogin | null {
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
    !(Date.parse(login.expires_at) > Date.now()) ||
    Date.parse(login.expires_at) > Date.now() + week + 60000
  )
    return null
  return { token: login.token, expires_at: login.expires_at }
}

async function account(
  login: Login,
  action: 'renew_gateway' | 'renew_embed' | 'sign_out_gateway',
  signal: AbortSignal,
) {
  let response: Response
  if ('sessionId' in login) {
    const result = await plannerSession({
      data: { action, sessionId: login.sessionId },
      signal,
    })
    response = Response.json({ data: result.access }, { status: result.status })
  } else
    response = await fetch(endpoint, {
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
    })
  if (response.status === 401 || response.status === 404) {
    forgetLogin(login)
    throw new Error('Session expired. Sign in again.')
  }
  if (!response.ok)
    throw new Error('Could not reach your AI account. Please retry.')
  return response
}

export async function signOut(login: Login) {
  forgetLogin(login)
  await account(login, 'sign_out_gateway', AbortSignal.timeout(15000))
}

export async function usageToken(login: Login, signal: AbortSignal) {
  const response = await account(login, 'renew_embed', signal)
  const { data } = await response.json()
  if (
    typeof data?.token !== 'string' ||
    !data.token ||
    !(Date.parse(data.expires_at) > Date.now())
  )
    throw new Error('Invalid usage session.')
  return data.token as string
}

const errorKey = 'focusedobjective.planner.errors'
type Diagnostics = { status: number; finish?: string; tokens?: number }

export function plannerErrors(): string[] {
  try {
    const rows = JSON.parse(sessionStorage.getItem(errorKey) ?? '[]')
    if (Array.isArray(rows))
      return rows.filter((row) => typeof row === 'string').slice(0, 10)
  } catch {
    // Browser storage may be disabled.
  }
  return []
}

// Only allowlisted response metadata and fixed local validation messages.
function recordError(details: Diagnostics, reason: string) {
  console.warn('[Planner]', details, reason)
  const label = [
    new Date().toISOString(),
    'HTTP ' + details.status,
    details.finish && 'finish ' + details.finish,
    details.tokens !== undefined && details.tokens + ' output tokens',
  ]
    .filter(Boolean)
    .join(' · ')
  try {
    sessionStorage.setItem(
      errorKey,
      JSON.stringify([label + ' — ' + reason, ...plannerErrors()].slice(0, 10)),
    )
  } catch {
    // A failed diagnostic write must not interfere with a reply.
  }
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
        'X-UsageTap-Feature': 'coaching.chat',
        'X-UsageTap-Environment': 'production',
      },
      body: JSON.stringify({
        ...plannerRequest,
        messages: [
          ...plannerRequest.messages,
          { role: 'user', content: context },
        ],
      }),
    },
  )
  const diagnostics: Diagnostics = {
    status: response.status,
  }
  try {
    if (response.status === 402)
      throw new PlannerReplyError('Check your AI credit before trying again.')
    if (response.status === 429)
      throw new PlannerReplyError('Too many requests. Please wait a moment.')
    if (!response.ok)
      throw new PlannerReplyError(
        'AI coaching is unavailable. Your answer is still here.',
      )
    const output = await response.json()
    const choice = output?.choices?.[0]
    if (
      ['length', 'stop', 'content_filter', 'tool_calls'].includes(
        choice?.finish_reason,
      )
    )
      diagnostics.finish = choice.finish_reason
    if (Number.isSafeInteger(output?.usage?.completion_tokens))
      diagnostics.tokens = output.usage.completion_tokens
    if (diagnostics.finish === 'length')
      throw new PlannerReplyError(
        'The AI reply reached the output limit before it finished.',
      )
    if (diagnostics.finish === 'content_filter')
      throw new PlannerReplyError('The AI provider filtered the reply.')
    const text = choice?.message?.content
    if (typeof text !== 'string' || !text.trim())
      throw new PlannerReplyError('The AI coach did not return a response.')
    const turn = aiTurn(text, context, diagnostics.finish)
    if (turn.textOnly)
      recordError(
        diagnostics,
        'Text reply received instead of JSON. Plan unchanged.',
      )
    return turn
  } catch (error) {
    if (signal.aborted) throw error
    // Native parse errors and untrusted provider messages can include private text.
    const reason =
      error instanceof PlannerReplyError
        ? error.message
        : 'The AI service returned a malformed response.'
    recordError(diagnostics, reason)
    throw new Error(reason + ' Your draft is unchanged.')
  }
}
