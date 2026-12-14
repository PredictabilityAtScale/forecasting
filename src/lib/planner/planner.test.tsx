// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DashboardPlanner } from '../../routes/dashboard-planner'
import { ask, readLogin, origin, signup, signupAvailable } from './gateway'
import {
  answerPlan,
  briefMarkdown,
  plannerContext,
  planMarkdown,
} from './engine.mjs'
import { starters } from './starters'
import { getEntryBySlug } from '../../data/articles'
import SimpleMarkdown from '../../components/SimpleMarkdown'

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => () => ({}),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
HTMLElement.prototype.scrollIntoView = vi.fn()
afterEach(() => {
  cleanup()
  window.history.replaceState({}, '', '/')
  localStorage.clear()
  vi.unstubAllGlobals()
})

test('article links stay valid and every starter opens with a matching brief and trap', () => {
  const article = getEntryBySlug(
    'every-improvement-deserves-a-question-about-cost',
  )
  expect(article?.status).toBe('published')
  const page = render(<SimpleMarkdown content={article!.markdown} />)
  const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
  page.unmount()
  for (const id of [
    'reviews',
    'support',
    'issues',
    'sales',
    'saas',
    'training',
  ]) {
    expect(links).toContain('/dashboard-planner?example=' + id)
  }
  for (const item of starters) {
    const href = '/dashboard-planner?example=' + item.id
    window.history.replaceState({}, '', href)
    const planner = render(<DashboardPlanner />)
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      item.prompt,
    )
    expect(
      screen.getByRole('region', { name: 'Working plan' }).textContent,
    ).toContain(item.inputs)
    const plan = answerPlan({}, 'topic', item.prompt)
    expect(briefMarkdown(plan)).toContain(item.inputs)
    expect(planMarkdown(plan)).toContain(item.trap)
    planner.unmount()
  }
})

test.each(starters)('starts $id with one click in guided mode', (item) => {
  render(<DashboardPlanner />)
  if (signup) fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText(item.prompt))
  expect(
    screen.getByRole<HTMLTextAreaElement>('textbox', { name: /What decision/ })
      .value,
  ).toBe('')
  expect(
    screen.getByText(item.prompt, { selector: '.planner-user' }),
  ).toBeTruthy()
  expect(screen.getByRole('button', { name: item.measure })).toBeTruthy()
  expect(screen.getByText('New reply')).toBeTruthy()
  expect(
    screen
      .getByRole<HTMLTextAreaElement>('textbox')
      .labels[0].closest('.planner-coach'),
  ).toBeTruthy()
  expect(screen.getByText('Full diagram ↓')).toBeTruthy()
  expect(
    screen.getByText(/Coaching takeaways/).parentElement?.hasAttribute('open'),
  ).toBe(true)
  expect(
    screen.getByText('Trap · ' + item.trap).parentElement?.hasAttribute('open'),
  ).toBe(true)
})

test.runIf(Boolean(signup))(
  'canceling a starter keeps the KPI editable and clears automatic sending',
  async () => {
    const request = vi.fn(async () =>
      Response.json({
        data: { gatewayEnabled: true, origin: window.location.origin },
      }),
    )
    vi.stubGlobal('fetch', request)
    render(<DashboardPlanner />)
    fireEvent.click(screen.getByText('Weekly team throughput'))
    fireEvent.click(await screen.findByText('Cancel sign-in'))
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      'Weekly team throughput',
    )
    fireEvent.click(screen.getByText('Login (for AI access)'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'Login (for AI access)',
    )
    fireEvent(
      window,
      new MessageEvent('message', {
        origin,
        source: frame.contentWindow,
        data: {
          type: 'usagetap.customerSignup.gatewayLogin',
          login: {
            token: 'a'.repeat(43),
            expires_at: new Date(Date.now() + 60000).toISOString(),
          },
        },
      }),
    )
    expect(await screen.findByText('Send to AI')).toBeTruthy()
    expect(request).toHaveBeenCalledTimes(2)
  },
)

test('save and start new keeps both conversations across switches and reloads', () => {
  const page = render(<DashboardPlanner />)
  if (signup) fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Weekly team throughput'))
  fireEvent.click(screen.getByText('Save and start new'))
  page.unmount()
  const second = render(<DashboardPlanner />)
  expect(screen.getByText('Saved plans (1)')).toBeTruthy()
  if (signup) fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Sales win rate'))
  fireEvent.click(screen.getByText('Saved plans (1)'))
  fireEvent.click(
    screen.getByRole('button', { name: /Weekly team throughput/ }),
  )
  second.unmount()
  render(<DashboardPlanner />)
  expect(
    screen.getByText('Weekly team throughput', { selector: '.planner-user' }),
  ).toBeTruthy()
  fireEvent.click(screen.getByText('Saved plans (1)'))
  fireEvent.click(screen.getByRole('button', { name: /Sales win rate/ }))
  expect(
    screen.getByText('Sales win rate', { selector: '.planner-user' }),
  ).toBeTruthy()
})

test('a failed save preserves the open plan', () => {
  render(<DashboardPlanner />)
  if (signup) fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Weekly team throughput'))
  const write = vi
    .spyOn(Storage.prototype, 'setItem')
    .mockImplementation(() => {
      throw new Error('full')
    })
  try {
    fireEvent.click(screen.getByText('Save and start new'))
    expect(screen.getByRole('alert').textContent).toContain('Could not save')
    expect(
      screen.getByText('Weekly team throughput', { selector: '.planner-user' }),
    ).toBeTruthy()
  } finally {
    write.mockRestore()
  }
})

test('switching domains preserves custom drafts and an article link preserves saved work', () => {
  const page = render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Our existing decision' } })
  fireEvent.click(screen.getByText(starters[0].prompt))
  expect(box.value).toBe('Our existing decision')
  fireEvent.click(screen.getByText('Continue'))
  page.unmount()
  window.history.replaceState({}, '', '/dashboard-planner?example=sales')
  render(<DashboardPlanner />)
  expect(screen.getByText(/Your saved plan is open/)).toBeTruthy()
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).toContain('Our existing decision')
})

test('a training decision produces a usable guided brief with missing feedback visible', () => {
  render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Training application rate'))
  for (const answer of [
    'Revise the exercise',
    'Only enthusiasts respond',
    'Decisions changed show whether the exercise helped.',
    'Set a baseline',
    'Too few replies',
    'Review in one month',
  ]) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: answer } })
    fireEvent.click(screen.getByText('Continue'))
  }
  fireEvent.click(screen.getByText('Data brief'))
  const brief = screen.getByRole('region', { name: 'Working plan' }).textContent
  expect(brief).toContain('Share of invited learners who did not respond')
  expect(brief).toContain('Review in one month')
  expect(brief).toContain('One row per learner')
})

test('guided planner works without a dashboard and restores the conversation', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const page = render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Seven-day PR merge rate'))
  expect(
    screen.getByRole('button', {
      name: 'Share of PRs merged within seven days',
    }),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(screen.getByText('A different mix of work')).toBeTruthy()
  page.unmount()
  render(<DashboardPlanner />)
  expect(
    screen.getByRole('button', {
      name: 'Share of PRs merged within seven days',
    }),
  ).toBeTruthy()
  fireEvent.click(screen.getByText('Data brief'))
  expect(screen.getByText('Download data brief')).toBeTruthy()
  expect(
    screen
      .getByRole('link', { name: /Book a consultation/ })
      .getAttribute('href'),
  ).toBe('/book')
  expect(request).not.toHaveBeenCalled()
})

test('accepts only the hosted frame and exchanges its login for a metered credential', async () => {
  const login = {
    token: 'a'.repeat(43),
    expires_at: new Date(Date.now() + 60000).toISOString(),
  }
  const event = new MessageEvent('message', {
    origin,
    source: window,
    data: { type: 'usagetap.customerSignup.gatewayLogin', login },
  })
  expect(readLogin(event, null)).toBeNull()
  expect(
    readLogin(
      new MessageEvent('message', {
        origin: 'https://example.org',
        source: window,
        data: event.data,
      }),
      window,
    ),
  ).toBeNull()
  expect(readLogin(event, window)).toEqual(login)
  const plan = {
    topic: 'Training',
    measure: 'Applied a lesson',
    why: 'Count actions.',
    counter: 'Missing follow-ups',
    cost: 'Survivorship bias',
    dataBrief: [
      {
        name: 'Changed decisions',
        route: 'manual',
        availability: 'unknown',
        priority: 'first',
        inputs: 'One response per learner',
        method: 'Sample learners',
        decision: 'Revise exercises',
      },
    ],
  }
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ data: { ...login, token: 'metered' } }),
    )
    .mockResolvedValueOnce(
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                plan,
                reply: 'Check for application.',
                nextQuestion: 'What changed?',
              }),
            },
          },
        ],
      }),
    )
  vi.stubGlobal('fetch', request)
  const context = plannerContext([], 'What to measure?', 'Training')
  const turn = await ask(login, context, new AbortController().signal)
  expect(JSON.parse(request.mock.calls[0][1].body).action).toBe('renew_gateway')
  expect(request.mock.calls[1][1].headers).toMatchObject({
    Authorization: 'Bearer metered',
    'X-UsageTap-Feature': 'coaching.chat',
    'X-UsageTap-Environment': 'production',
  })
  expect(
    JSON.parse(request.mock.calls[1][1].body).response_format,
  ).toMatchObject({
    type: 'json_schema',
    json_schema: { name: 'dashboard_planner', strict: true },
  })
  expect(JSON.parse(request.mock.calls[1][1].body).messages[1].content).toBe(
    context,
  )
  expect(briefMarkdown(turn.plan)).toContain('Verify availability')
  expect(briefMarkdown(turn.plan)).toContain('Revise exercises')
  if (signup) {
    request.mockResolvedValueOnce(
      Response.json({
        data: {
          gatewayEnabled: true,
          origin:
            'chrome-extension://example; ' +
            window.location.origin +
            '; https://www.focusedobjective.com',
        },
      }),
    )
    render(<DashboardPlanner />)
    fireEvent.click(screen.getByText('Training application rate'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'Login (for AI access)',
    )
    expect(frame.src).toBe(signup)
    expect(request.mock.calls[2][0]).toBe(request.mock.calls[0][0])
    expect(request.mock.calls[2][1].body).toBeUndefined()
    const post = vi.spyOn(frame.contentWindow!, 'postMessage')
    fireEvent.load(frame)
    expect(post).toHaveBeenCalledWith(
      { type: 'usagetap.customerSignup.requestGateway' },
      origin,
    )
    expect(request).toHaveBeenCalledTimes(3)
    expect(screen.getByText(/After sign-in/).textContent).toContain(
      'Training application rate',
    )
    const respond = (changes: object, reply: string, nextQuestion: string) => {
      request
        .mockResolvedValueOnce(
          Response.json({ data: { ...login, token: 'metered' } }),
        )
        .mockResolvedValueOnce(
          Response.json({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    plan: changes,
                    reply,
                    nextQuestion,
                  }),
                },
              },
            ],
          }),
        )
    }
    respond(
      {
        ...plan,
        takeaways: [
          {
            kind: 'trap',
            name: 'Response bias',
            why: 'Only enthusiasts reply.',
            check: 'Sample nonrespondents.',
            question: 'Who did we miss?',
          },
        ],
      },
      'Check for application.',
      'What changed?',
    )
    fireEvent(
      window,
      new MessageEvent('message', {
        origin,
        source: frame.contentWindow,
        data: event.data,
      }),
    )
    await screen.findByRole('textbox', { name: 'What changed?' })
    fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
    fireEvent.click(screen.getByText('Discuss in chat'))
    const box = screen.getByRole<HTMLTextAreaElement>('textbox')
    expect(box.value).toContain('Who did we miss?')
    fireEvent.click(screen.getByText('Change KPI'))
    fireEvent.click(screen.getByText('Cancel edit'))
    expect(box.value).toContain('Who did we miss?')
    fireEvent.change(box, { target: { value: '' } })
    fireEvent.click(screen.getByText('Change KPI'))
    fireEvent.change(box, { target: { value: 'Count verified changes' } })
    respond({ ...plan, measure: 'Verified changes' }, 'Review a sample.', '')
    fireEvent.click(screen.getByText('Send to AI'))
    await screen.findByText('Your draft is ready to review.')
    const sent = JSON.parse(
      JSON.parse(request.mock.calls[6][1].body).messages[1].content,
    )
    expect(sent.question).toBe('What should the main measure be instead?')
    expect(sent.recent[0].answer).toBe('Training application rate')
    expect(sent.plan.measure).toBe(plan.measure)
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    fireEvent.click(screen.getByText('Copy plan'))
    await screen.findByText('Plan copied.')
    expect(writeText.mock.calls[0][0]).toContain('Verified changes')
    expect(writeText.mock.calls[0][0]).toContain('Response bias')
    fireEvent.click(screen.getByText('Data brief'))
    fireEvent.click(screen.getByText('Refine in chat'))
    expect(box.value).toContain('prioritized data brief')
    expect(request).toHaveBeenCalledTimes(7)
  }
})

test.runIf(Boolean(signup))(
  'checks exact web origins and preserves the draft if only Chrome is enabled',
  async () => {
    const chrome = 'chrome-extension://paikimdpdjdjgbdnepbfndblkhjlbldi'
    const domains =
      chrome +
      '; https://focusedobjective.com; https://www.focusedobjective.com'
    const request = vi
      .fn()
      .mockImplementation(async () =>
        Response.json({ data: { origin: domains, gatewayEnabled: true } }),
      )
    vi.stubGlobal('fetch', request)
    const signal = new AbortController().signal
    expect(await signupAvailable('https://focusedobjective.com', signal)).toBe(
      true,
    )
    expect(
      await signupAvailable('https://www.focusedobjective.com', signal),
    ).toBe(true)
    expect(
      await signupAvailable('https://focusedobjective.com.example.org', signal),
    ).toBe(false)
    request.mockResolvedValueOnce(
      Response.json({ data: { origin: chrome, gatewayEnabled: true } }),
    )
    render(<DashboardPlanner />)
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Review speed' },
    })
    fireEvent.click(screen.getByText('Login (for AI access)'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByTitle('Login (for AI access)')).toBeNull()
    fireEvent.click(screen.getByText('Use guided questions'))
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      'Review speed',
    )
  },
)

test('Enter continues, Ctrl+Enter replaces the selection with a newline and composition never submits', () => {
  render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Review or speed' } })
  box.setSelectionRange(6, 10)
  fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true })
  expect(box.value).toBe('Review\nspeed')
  expect(box.selectionStart).toBe(7)
  expect(fireEvent.keyDown(box, { key: 'Enter', shiftKey: true })).toBe(true)
  fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
  fireEvent.keyDown(box, { key: 'Enter', repeat: true })
  expect(box.value).toBe('Review\nspeed')
  fireEvent.keyDown(box, { key: 'Enter' })
  expect(screen.getByText('Undo last answer')).toBeTruthy()
  expect(box.value).toBe('')
})

test('the balance compares all saved measures and keeps past suggestions separate without sending', () => {
  const plan = {
    measure: 'Seven-day merge rate',
    counter: 'New defects',
    takeaways: [
      { kind: 'measure', name: 'Draft time' },
      { kind: 'counter', name: 'Production rollbacks' },
      { kind: 'counter', name: 'Reopened PR warning' },
      { kind: 'trap', name: 'Changing PR mix' },
    ],
  }
  const turn = {
    ai: true,
    question: 'What matters?',
    answer: 'PRs',
    nextQuestion: 'What counts?',
    plan,
  }
  localStorage.setItem(
    'focusedobjective.dashboard-planner.v1',
    JSON.stringify([
      { ...turn, plan: { ...plan, counter: 'Older check' } },
      turn,
    ]),
  )
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<DashboardPlanner />)
  expect(
    document.querySelectorAll(
      '[aria-label="Working plan"] .force-column button',
    ),
  ).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(screen.getByText('Measures (2)')).toBeTruthy()
  expect(screen.getByText('Countermeasures (3)')).toBeTruthy()
  expect(screen.getByText('Earlier ideas (1)')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Draft time' }))
  fireEvent.click(screen.getByRole('button', { name: 'Reopened PR warning' }))
  fireEvent.click(screen.getByRole('button', { name: 'Opposite' }))
  expect(screen.getByText('Falling')).toBeTruthy()
  if (signup) {
    fireEvent.click(screen.getByText('Discuss this pattern →'))
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toContain(
      '“Draft time” is rising and “Reopened PR warning” is falling',
    )
  }
  const draft = screen.getByRole<HTMLTextAreaElement>('textbox').value
  const saved = localStorage.getItem('focusedobjective.dashboard-planner.v1')
  fireEvent.click(screen.getByRole('button', { name: 'Overview' }))
  const rings = Array.from(
    document.querySelectorAll('[aria-label="Working plan"] .force-hub circle'),
  )
  expect(
    rings.map((r) => [
      r.getAttribute('cx'),
      r.getAttribute('cy'),
      r.getAttribute('class'),
    ]),
  ).toEqual([
    ['50', '50', 'expected'],
    ['50', '50', 'beyond'],
  ])
  expect(Number(rings[0].getAttribute('r'))).toBeLessThan(
    Number(rings[1].getAttribute('r')),
  )
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).toMatch(/many-way tug-of-war/)
  expect(screen.queryByText('How much is too much?')).toBeNull()
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).toMatch(/what might give elsewhere/)
  expect(
    document.querySelectorAll(
      '[aria-label="Working plan"] .force-column button',
    ),
  ).toHaveLength(5)
  expect(
    document.querySelectorAll(
      '[aria-label="Working plan"] .force-diagram > svg:first-child path',
    ),
  ).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: 'Production rollbacks' }))
  expect(screen.getByText(/notice first/)).toBeTruthy()
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).not.toContain('Older check')
  fireEvent.click(screen.getByRole('button', { name: 'Full plan' }))
  expect(
    screen
      .getByRole('region', { name: 'Conversation history' })
      .querySelectorAll('.planner-user'),
  ).toHaveLength(2)
  expect(screen.getByRole('heading', { name: 'Data brief' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(screen.getByText('Countermeasures (3)')).toBeTruthy()
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(draft)
  expect(localStorage.getItem('focusedobjective.dashboard-planner.v1')).toBe(
    saved,
  )
  expect(request).not.toHaveBeenCalled()
})

test('a normal plain reply keeps the plan, cutoffs reject and diagnostics omit private text', async () => {
  const login = {
    token: 'a'.repeat(43),
    expires_at: new Date(Date.now() + 60000).toISOString(),
  }
  const request = vi.fn()
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', request)
  const context = plannerContext([], 'Which result?', 'PRIVATE_ANSWER')
  async function send(finish_reason: string) {
    request
      .mockResolvedValueOnce(
        Response.json({ data: { ...login, token: 'PRIVATE_TOKEN' } }),
      )
      .mockResolvedValueOnce(
        Response.json({
          choices: [
            {
              finish_reason,
              message: {
                content: 'PRIVATE_REPLY may matter. What would show value?',
              },
            },
          ],
          usage: { completion_tokens: 42 },
        }),
      )
    return ask(login, context, new AbortController().signal)
  }
  try {
    expect(await send('stop')).toMatchObject({
      textOnly: true,
      plan: {},
      nextQuestion: 'What would show value?',
    })
    expect(request).toHaveBeenCalledTimes(2)
    await expect(send('length')).rejects.toThrow(/output limit/)
    expect(log).toHaveBeenCalledWith(
      '[Planner]',
      { status: 200, finish: 'stop', tokens: 42 },
      expect.stringContaining('Plan unchanged'),
    )
    expect(JSON.stringify(log.mock.calls)).not.toContain('PRIVATE_')
  } finally {
    log.mockRestore()
  }
})
