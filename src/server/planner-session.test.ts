import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { handleSession } from './planner-session'
import { week } from '#/lib/planner/remember'

const api = vi.hoisted(() => ({
  getRequestHeader: vi.fn(),
  setResponseHeader: vi.fn(),
  getCookie: vi.fn(),
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
}))
vi.mock('@tanstack/react-start/server', () => api)
const origin = 'https://focusedobjective.com'
const token = 'a'.repeat(43)
const request = vi.fn<typeof fetch>()
beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', request)
  api.getRequestHeader.mockImplementation((header) =>
    header === 'origin' ? origin : 'focusedobjective.com',
  )
})
afterEach(() => vi.unstubAllGlobals())

async function save() {
  const result = await handleSession({
    action: 'remember',
    token,
    expires_at: new Date(Date.now() + 2 * week).toISOString(),
  })
  expect(JSON.stringify(result)).not.toContain(token)
  const [name, value, options] = api.setCookie.mock.calls[0]
  expect(name).toMatch(/^__Host-planner-/)
  expect(options).toMatchObject({
    secure: true,
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
  })
  expect(options.expires.getTime()).toBeLessThanOrEqual(Date.now() + week)
  api.getCookie.mockReturnValue(value)
  return result.sessionId!
}

test.each(['renew_gateway', 'renew_embed'] as const)(
  'exchanges the cookie only for %s',
  async (action) => {
    const sessionId = await save()
    const access = {
      token: 'short-lived',
      expires_at: new Date(Date.now() + 300000).toISOString(),
    }
    request.mockResolvedValueOnce(Response.json({ data: access }))
    expect(await handleSession({ action, sessionId })).toEqual({
      status: 200,
      access,
    })
    const [, init] = request.mock.calls[0]
    expect(init?.headers).toMatchObject({ Origin: origin })
    expect(JSON.parse(String(init?.body))).toEqual({ action, token })
    expect(api.setCookie).toHaveBeenCalledTimes(1)
    expect(api.setResponseHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store',
    )
  },
)

test('a stale tab or different site cannot use or clear another login', async () => {
  const sessionId = await save()
  for (const action of ['renew_gateway', 'sign_out_gateway'] as const) {
    expect(
      await handleSession({ action, sessionId: crypto.randomUUID() }),
    ).toEqual({ status: 401 })
  }
  api.getRequestHeader.mockReturnValueOnce('https://other.example')
  await expect(
    handleSession({ action: 'sign_out_gateway', sessionId }),
  ).rejects.toThrow('Invalid planner origin')
  expect(request).not.toHaveBeenCalled()
  expect(api.deleteCookie).not.toHaveBeenCalled()
})

test('sign out clears the cookie even when remote revocation fails', async () => {
  const sessionId = await save()
  request.mockRejectedValueOnce(new Error('offline'))
  expect(
    await handleSession({ action: 'sign_out_gateway', sessionId }),
  ).toEqual({ status: 503 })
  expect(api.deleteCookie).toHaveBeenCalledWith(
    api.setCookie.mock.calls[0][0],
    expect.objectContaining({ path: '/', secure: true }),
  )
})
