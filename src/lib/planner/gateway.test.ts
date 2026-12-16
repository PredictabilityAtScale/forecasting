// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { plannerContext } from './engine.mjs'
import { ask, plannerErrors } from './gateway'

vi.mock('./remember', () => ({
  organization: 'test',
  endpoint: 'https://example.test/signup',
  plannerSession: vi.fn(),
  week: 7 * 86400000,
}))

const login = {
  token: 'PRIVATE_TOKEN',
  expires_at: new Date(Date.now() + 600000).toISOString(),
}
const context = plannerContext([], 'Which metric?', 'PRIVATE_TOPIC')
const reply = JSON.stringify({
  reply: 'Check café visits.',
  nextQuestion: 'How often?',
  plan: { topic: 'Visits' },
})
const event = (data: unknown) => 'data: ' + JSON.stringify(data) + '\r\n\r\n'
const chunk = (content: string, finish_reason: string | null = null) =>
  event({ choices: [{ delta: { content }, finish_reason }] })

function stream(data: string) {
  const bytes = new TextEncoder().encode(data)
  return new Response(
    new ReadableStream({
      start(controller) {
        // Split both event boundaries and multibyte characters.
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        controller.close()
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
  )
}

function setup() {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  return request
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

test('assembles a single streamed plan across keepalives and usage events', async () => {
  const request = setup()
    .mockResolvedValueOnce(Response.json({ data: login }))
    .mockResolvedValueOnce(
      stream(
        chunk('') +
          chunk(reply.slice(0, 10)) +
          ': keepalive\n\n' +
          chunk(reply.slice(10), 'stop') +
          event({ choices: [], usage: { completion_tokens: 37 } }) +
          'data: [DONE]\n\n',
      ),
    )
  const progress = vi.fn()
  const turn = await ask(login, context, new AbortController().signal, progress)
  expect(progress.mock.calls).toEqual([
    [0],
    [10],
    [new TextEncoder().encode(reply).length],
  ])
  expect(turn).toMatchObject(JSON.parse(reply))
  const { headers, body } = request.mock.calls[1][1]
  expect(JSON.parse(body).stream).toBe(true)
  expect(headers['X-Client-Request-Id']).toBeTruthy()
  expect(headers['Idempotency-Key']).toBe(headers['X-Client-Request-Id'])
  expect(plannerErrors()).toEqual([])
})

test.each([
  [chunk(reply), /ended before it finished/],
  [chunk(reply) + event({ error: 'PRIVATE_ERROR' }), /interrupted/],
  [chunk(reply, 'length') + 'data: [DONE]\n\n', /output limit/],
  ['data: PRIVATE_ERROR\n\n', /malformed/],
] as const)(
  'rejects interrupted or invalid stream %# without resending',
  async (data, reason) => {
    const request = setup()
      .mockResolvedValueOnce(Response.json({ data: login }))
      .mockResolvedValueOnce(stream(data))
    await expect(
      ask(login, context, new AbortController().signal),
    ).rejects.toThrow(reason)
    expect(request).toHaveBeenCalledTimes(2)
    expect(plannerErrors()[0]).toContain(
      request.mock.calls[1][1].headers['X-Client-Request-Id'],
    )
    expect(plannerErrors()[0]).not.toContain('PRIVATE_')
  },
)

test.each(['account', 'reply'])(
  'identifies a %s timeout without retrying',
  async (stage) => {
    const request = setup()
    if (stage === 'reply')
      request.mockResolvedValueOnce(Response.json({ data: login }))
    request.mockRejectedValueOnce(
      new DOMException('signal timed out', 'TimeoutError'),
    )
    await expect(
      ask(login, context, new AbortController().signal),
    ).rejects.toThrow(
      stage === 'reply'
        ? /waiting for the AI reply/
        : /account check timed out/,
    )
    expect(request).toHaveBeenCalledTimes(stage === 'reply' ? 2 : 1)
    expect(plannerErrors()[0]).toContain(' ms')
    expect(plannerErrors()[0]).not.toContain('PRIVATE_')
  },
)

test('cancelling while waiting for a reply creates no failure report', async () => {
  const controller = new AbortController()
  setup()
    .mockResolvedValueOnce(Response.json({ data: login }))
    .mockImplementationOnce(() => {
      controller.abort()
      throw controller.signal.reason
    })
  await expect(ask(login, context, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(plannerErrors()).toEqual([])
})
