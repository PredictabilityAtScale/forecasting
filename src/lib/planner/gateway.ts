import { EventSourceParserStream } from 'eventsource-parser/stream'
import { aiTurn, PlannerReplyError } from './engine.mjs'
import plannerRequest from './planner-request.json' with { type: 'json' }
import { endpoint, organization as id, plannerSession, week } from './remember'

export const origin = 'https://usagetap.com'
export const signup = /^[a-zA-Z0-9_-]{1,100}$/.test(id)
  ? origin + '/signup/embed/' + id
  : ''

export function configureSignup(frame: HTMLIFrameElement) {
  const target = frame.contentWindow
  target?.postMessage(
    {
      type: 'usagetap.customerSignup.configure',
      text: {
        title: 'Register or sign-in for AI access',
        description:
          "Enter your name and email address, and we'll send you an authentication code. This gives you access to the AI features and includes a generous initial credit.",
        verificationDescription:
          "Check your email and enter the code within 15 minutes. Also check your spam folder; it's from noreply@usagetap.com.",
      },
    },
    origin,
  )
  target?.postMessage(
    { type: 'usagetap.customerSignup.requestGateway' },
    origin,
  )
}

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
  if (response.status === 504 && action === 'renew_gateway')
    throw new DOMException('Account timed out', 'TimeoutError')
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
type Diagnostics = {
  status?: number
  finish?: string
  tokens?: number
  requestId?: string
  elapsedMs?: number
}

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

export function clearPlannerErrors() {
  try {
    sessionStorage.removeItem(errorKey)
    return true
  } catch {
    return false
  }
}

// Only allowlisted response metadata and fixed local validation messages.
function recordError(details: Diagnostics, reason: string) {
  console.warn('[Planner]', details, reason)
  const label = [
    new Date().toISOString(),
    details.status && 'HTTP ' + details.status,
    details.finish && 'finish ' + details.finish,
    details.tokens !== undefined && details.tokens + ' output tokens',
    details.elapsedMs !== undefined && details.elapsedMs + ' ms',
    details.requestId,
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

// Assemble one complete turn before applying the existing schema and plan checks.
// The gateway can send keepalives while the provider is generating the reply.
async function readReply(
  response: Response,
  diagnostics: Diagnostics,
  onProgress?: (bytes: number) => void,
) {
  function readChunk(output: {
    error?: unknown
    choices?: Array<{
      finish_reason?: string
      message?: { content?: string }
      delta?: { content?: string }
    }>
    usage?: { completion_tokens?: number }
  }) {
    if (output.error)
      throw new PlannerReplyError('The AI service interrupted the reply.')
    const choice = output.choices?.[0]
    const finish = choice?.finish_reason
    if (
      finish &&
      ['length', 'stop', 'content_filter', 'tool_calls'].includes(finish)
    )
      diagnostics.finish = finish
    if (Number.isSafeInteger(output.usage?.completion_tokens))
      diagnostics.tokens = output.usage?.completion_tokens
    const content = choice?.delta?.content ?? choice?.message?.content
    return typeof content === 'string' ? content : ''
  }

  if (!response.headers.get('content-type')?.startsWith('text/event-stream'))
    return readChunk(await response.json())
  if (!response.body) throw new PlannerReplyError('The AI reply was empty.')
  const reader = response.body
    .pipeThrough(new TextDecoderStream())
    .pipeThrough(new EventSourceParserStream())
    .getReader()
  // Count only UTF-8 reply content, excluding SSE framing, keepalives and usage.
  const encoder = new TextEncoder()
  let bytes = 0
  let text = ''
  try {
    onProgress?.(0)
    for (;;) {
      const { value, done } = await reader.read()
      if (done)
        throw new PlannerReplyError('The AI reply ended before it finished.')
      if (value.data === '[DONE]') return text
      const content = readChunk(JSON.parse(value.data))
      if (!content) continue
      text += content
      bytes += encoder.encode(content).byteLength
      onProgress?.(bytes)
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

export async function ask(
  login: Login,
  context: string,
  signal: AbortSignal,
  onProgress?: (bytes: number) => void,
) {
  const started = Date.now()
  const diagnostics: Diagnostics = {}
  const renewalSignal = AbortSignal.any([signal, AbortSignal.timeout(15000)])
  let replySignal: AbortSignal | undefined
  try {
    const renewal = await account(login, 'renew_gateway', renewalSignal)
    const access = (await renewal.json()).data
    if (!access?.token || !(Date.parse(access.expires_at) > Date.now()))
      throw new Error('Session expired. Sign in again.')
    renewalSignal.throwIfAborted()
    diagnostics.requestId = crypto.randomUUID()
    replySignal = AbortSignal.any([signal, AbortSignal.timeout(120000)])
    const response = await fetch(
      'https://gateway.usagetap.com/v1/chat/completions',
      {
        method: 'POST',
        signal: replySignal,
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + access.token,
          'X-Client-Request-Id': diagnostics.requestId,
          'Idempotency-Key': diagnostics.requestId,
          'X-UsageTap-Feature': 'coaching.chat',
          'X-UsageTap-Environment': 'production',
        },
        body: JSON.stringify({
          ...plannerRequest,
          stream: true,
          messages: [
            ...plannerRequest.messages,
            { role: 'user', content: context },
          ],
        }),
      },
    )
    diagnostics.status = response.status
    if (response.status === 409)
      throw new PlannerReplyError(
        'The AI gateway already received this request. Check AI usage before sending again.',
      )
    if (response.status === 504)
      throw new PlannerReplyError(
        'The AI gateway timed out waiting for a reply.',
      )
    if (response.status === 402)
      throw new PlannerReplyError('Check your AI credit before trying again.')
    if (response.status === 429)
      throw new PlannerReplyError('Too many requests. Please wait a moment.')
    if (!response.ok)
      throw new PlannerReplyError(
        'AI coaching is unavailable. Your answer is still here.',
      )
    const text = await readReply(response, diagnostics, onProgress)
    replySignal.throwIfAborted()
    if (diagnostics.finish === 'length')
      throw new PlannerReplyError(
        'The AI reply reached the output limit before it finished.',
      )
    if (diagnostics.finish === 'content_filter')
      throw new PlannerReplyError('The AI provider filtered the reply.')
    if (!text.trim())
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
    diagnostics.elapsedMs = Date.now() - started
    const timedOut =
      (replySignal ?? renewalSignal).aborted ||
      (typeof error === 'object' &&
        error !== null &&
        'name' in error &&
        error.name === 'TimeoutError')
    if (!replySignal && !timedOut) throw error
    // Native parse errors and untrusted provider messages can include private text.
    let reason = 'The AI service returned a malformed response.'
    if (timedOut)
      reason = replySignal
        ? 'Timed out waiting for the AI reply. Check AI usage before sending again.'
        : 'The AI account check timed out. Your message was not sent.'
    else if (error instanceof PlannerReplyError) reason = error.message
    else if (!diagnostics.status || error instanceof TypeError)
      reason =
        'Lost the connection to the AI coach. Check AI usage before sending again.'
    recordError(diagnostics, reason)
    throw new Error(reason + ' Your draft is unchanged.')
  }
}
