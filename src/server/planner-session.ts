import { randomUUID } from 'node:crypto'
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  setCookie,
  setResponseHeader,
} from '@tanstack/react-start/server'
import { endpoint, organization, week } from '#/lib/planner/remember'
import type { SessionRequest } from '#/lib/planner/remember'

const name = '__Host-planner-' + organization
const options = {
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'strict',
} as const

export async function handleSession(data: SessionRequest) {
  setResponseHeader('Cache-Control', 'no-store')
  const origin = getRequestHeader('origin')
  if (
    !/^[\w-]{1,100}$/.test(organization) ||
    !origin ||
    origin !== 'https://' + getRequestHeader('host')
  ) {
    throw new Error('Invalid planner origin')
  }
  if (data.action === 'remember') {
    const expires = new Date(
      Math.min(Date.parse(data.expires_at), Date.now() + week),
    )
    if (!(expires.getTime() > Date.now())) throw new Error('Expired login')
    const sessionId = randomUUID()
    setCookie(name, sessionId + '.' + data.token, { ...options, expires })
    return { status: 200, sessionId, expires_at: expires.toISOString() }
  }
  // A stale tab must never use or clear a different customer's newer cookie.
  const [sessionId, token] = getCookie(name)?.split('.') ?? []
  if (sessionId !== data.sessionId || !token || !/^[\w-]{43}$/.test(token))
    return { status: 401 }
  const revoke = data.action === 'sign_out_gateway'
  if (revoke) deleteCookie(name, options)
  const signal = AbortSignal.timeout(12000)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        Origin: origin,
        Accept: 'application/vnd.usagetap.v1+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: data.action, token }),
      signal,
    })
    if (!response.ok || revoke) return { status: response.status }
    const { data: access } = await response.json()
    if (
      typeof access?.token !== 'string' ||
      access.token === token ||
      typeof access.expires_at !== 'string'
    )
      return { status: 502 }
    return {
      status: 200,
      access: {
        token: access.token as string,
        expires_at: access.expires_at as string,
      },
    }
  } catch {
    return { status: signal.aborted ? 504 : 503 }
  }
}
