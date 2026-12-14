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

test('the article opens an editable starter for every domain with a matching brief and trap', () => {
  const article = getEntryBySlug(
    'every-improvement-deserves-a-question-about-cost',
  )
  expect(article?.status).toBe('published')
  const page = render(<SimpleMarkdown content={article!.markdown} />)
  const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
  page.unmount()
  for (const item of starters) {
    const href = '/dashboard-planner?example=' + item.id
    expect(links).toContain(href)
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

test('switching domains preserves custom drafts and an article link preserves saved work', () => {
  const page = render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  for (const item of starters) fireEvent.click(screen.getByText(item.prompt))
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  expect(box.value).toBe(starters.at(-1)?.prompt)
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
  fireEvent.click(
    screen.getByText('Does our training change decisions at work?'),
  )
  fireEvent.click(screen.getByText('Continue'))
  for (const answer of [
    'Revise the exercise',
    'Only enthusiasts respond',
    'Unknown',
    'Invite a sample of learners',
    'Set a baseline',
    'Too few replies',
    'Review in one month',
  ]) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: answer } })
    fireEvent.click(screen.getByText('Continue'))
  }
  fireEvent.click(screen.getByText('Data brief'))
  const brief = screen.getByRole('region', { name: 'Working plan' }).textContent
  expect(brief).toContain('Invite a sample of learners')
  expect(brief).toContain('Review in one month')
  expect(brief).toContain('One row per learner')
})

test('guided planner works without a dashboard and restores the conversation', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const page = render(<DashboardPlanner />)
  if (screen.queryByText('Use guided questions'))
    fireEvent.click(screen.getByText('Use guided questions'))
  fireEvent.click(screen.getByText('Can we merge more PRs within seven days?'))
  fireEvent.click(screen.getByText('Continue'))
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
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Training' },
    })
    fireEvent.click(screen.getByText('Sign in with UsageTap'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'UsageTap sign-in for AI coaching',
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
    fireEvent(
      window,
      new MessageEvent('message', {
        origin,
        source: frame.contentWindow,
        data: event.data,
      }),
    )
    expect(await screen.findByText('Send to AI')).toBeTruthy()
    expect(request).toHaveBeenCalledTimes(3)
    expect(screen.getByRole('textbox').getAttribute('disabled')).toBeNull()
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
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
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
    expect(sent.recent[0].answer).toBe('Training')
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
    fireEvent.click(screen.getByText('Sign in with UsageTap'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByTitle('UsageTap sign-in for AI coaching')).toBeNull()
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
  expect(document.querySelectorAll('.force-column button')).toHaveLength(5)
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
  const rings = Array.from(document.querySelectorAll('.force-hub circle'))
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
  expect(screen.getByText(/many-way tug-of-war/)).toBeTruthy()
  expect(screen.queryByText('How much is too much?')).toBeNull()
  expect(screen.getByText(/what might give elsewhere/)).toBeTruthy()
  expect(document.querySelectorAll('.force-column button')).toHaveLength(5)
  expect(
    document.querySelectorAll('.force-diagram > svg:first-child path'),
  ).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: 'Production rollbacks' }))
  expect(screen.getByText(/notice first/)).toBeTruthy()
  expect(screen.queryByText('Older check')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Full plan' }))
  expect(screen.getByText('Earlier messages (1)')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Data brief' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(screen.getByText('Countermeasures (3)')).toBeTruthy()
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(draft)
  expect(localStorage.getItem('focusedobjective.dashboard-planner.v1')).toBe(
    saved,
  )
  expect(request).not.toHaveBeenCalled()
})
