// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { PlannerUsage } from './PlannerUsage'
import { createCreditNotice } from './credit-notice.mjs'
import { plannerSession } from './remember'
import { DashboardPlanner } from '../../routes/dashboard-planner'
import {
  ask,
  markerKey,
  restoreLogin,
  plannerErrors,
  readLogin,
  origin,
  signup,
  signupAvailable,
} from './gateway'
import {
  answerPlan,
  briefMarkdown,
  plannerContext,
  planMarkdown,
} from './engine.mjs'
import { starters } from './starters'
import { chartPrompt, insightSeed, parseTitles } from './insights.mjs'
import { getEntryBySlug } from '../../data/articles'
import SimpleMarkdown from '../../components/SimpleMarkdown'

vi.mock('./remember', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  plannerSession: vi.fn(),
}))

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
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

test('credit notice uses total credit and warns once per low balance', async () => {
  const alert = vi.fn()
  vi.stubGlobal('alert', alert)
  const notice = createCreditNotice('AI usage')
  async function check(balances: Record<string, number>) {
    vi.stubGlobal('fetch', async () => Response.json({ data: { balances } }))
    await notice(async () => 'token', new AbortController().signal)
  }
  await check({ allocationCreditUsd: 0, purchasedCreditUsd: 4 })
  await check({ allocationCreditUsd: 0.3, purchasedCreditUsd: 0.3 })
  expect(alert).not.toHaveBeenCalled()
  await check({ remainingCreditUsd: 0.5 })
  await check({ remainingCreditUsd: 0.2 })
  expect(alert).toHaveBeenCalledTimes(1)
  expect(alert).toHaveBeenCalledWith(expect.stringContaining('total AI credit'))
  await check({ remainingCreditUsd: 2 })
  await check({ allocationCreditUsd: 0, purchasedCreditUsd: 0.1 })
  expect(alert).toHaveBeenCalledTimes(2)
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

function disableAI() {
  const checkbox = screen.getByLabelText<HTMLInputElement>('Disable all AI')
  if (!checkbox.checked) fireEvent.click(checkbox)
}

test.each(starters)('starts $id with one click in guided mode', (item) => {
  render(<DashboardPlanner />)
  if (signup) disableAI()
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
    fireEvent.click(screen.getByText('Sign up or sign in for AI'))
    fireEvent.click(await screen.findByText('Cancel sign-in'))
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      'Weekly team throughput',
    )
    fireEvent.click(screen.getByText('Sign up or sign in for AI'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'Login (for AI access)',
    )
    expect(screen.getByText('Loading sign-in…')).toBeTruthy()
    fireEvent.load(frame)
    expect(screen.queryByText('Loading sign-in…')).toBeNull()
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
    expect(localStorage.getItem(markerKey)).toBeNull()
    expect(request).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByText('AI usage'))
    expect(screen.getByTitle('UsageTap AI usage')).toBeTruthy()
    fireEvent.click(screen.getByText('Sign out'))
    await waitFor(() =>
      expect(screen.queryByTitle('UsageTap AI usage')).toBeNull(),
    )
    expect(screen.queryByText('AI usage')).toBeNull()
  },
)

test.runIf(Boolean(signup))(
  'remembering survives reopening without saving a bearer and sign out clears it',
  async () => {
    const login = {
      token: 'b'.repeat(43),
      expires_at: new Date(Date.now() + 600000).toISOString(),
    }
    const sessionId = 'b0c9a11d-bda2-456d-8bca-a9c492346749'
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          data: { gatewayEnabled: true, origin: window.location.origin },
        }),
      ),
    )
    vi.mocked(plannerSession)
      .mockResolvedValueOnce({
        status: 200,
        sessionId,
        expires_at: login.expires_at,
      })
      .mockResolvedValueOnce({ status: 200 })
    const page = render(<DashboardPlanner />)
    fireEvent.click(screen.getByText('Sign up or sign in for AI'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'Login (for AI access)',
    )
    const box = screen.getByLabelText<HTMLInputElement>(
      'Remember me for 7 days',
    )
    expect(box.checked).toBe(false)
    fireEvent.click(box)
    fireEvent(
      window,
      new MessageEvent('message', {
        source: frame.contentWindow,
        origin,
        data: { type: 'usagetap.customerSignup.gatewayLogin', login },
      }),
    )
    await screen.findByText('AI usage')
    expect(restoreLogin()).toEqual({ sessionId, expires_at: login.expires_at })
    expect(JSON.stringify(localStorage)).not.toContain(login.token)
    page.unmount()
    render(<DashboardPlanner />)
    fireEvent.click(await screen.findByText('Sign out'))
    await waitFor(() => expect(screen.queryByText('AI usage')).toBeNull())
    expect(restoreLogin()).toBeNull()
    expect(plannerSession).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: { action: 'sign_out_gateway', sessionId },
      }),
    )
  },
)

test.runIf(Boolean(signup))(
  'shows incoming bytes without exposing a partial plan and resets after cancellation',
  async () => {
    const expires_at = new Date(Date.now() + 60000).toISOString()
    localStorage.setItem(
      markerKey,
      JSON.stringify({ sessionId: crypto.randomUUID(), expires_at }),
    )
    const session = vi.mocked(plannerSession)
    for (let attempt = 0; attempt < 2; attempt++) {
      session
        .mockResolvedValueOnce({ status: 503 }) // Optional credit check
        .mockResolvedValueOnce({
          status: 200,
          access: { token: 'metered', expires_at },
        })
    }
    let stream: ReadableStreamDefaultController<Uint8Array>
    const request = vi.fn((_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller
          init.signal?.addEventListener('abort', () =>
            controller.error(init.signal?.reason),
          )
        },
      })
      return Promise.resolve(
        new Response(body, {
          headers: { 'Content-Type': 'text/event-stream' },
        }),
      )
    })
    vi.stubGlobal('fetch', request)
    function send(content: string) {
      const event = { choices: [{ delta: { content } }] }
      stream.enqueue(
        new TextEncoder().encode('data: ' + JSON.stringify(event) + '\n\n'),
      )
    }

    render(<DashboardPlanner />)
    fireEvent.click(screen.getByText('Weekly team throughput'))
    fireEvent.click(screen.getByText('Send to AI'))
    expect(screen.getByRole('button', { name: 'Thinking…' })).toBeTruthy()
    await screen.findByRole('button', { name: 'Connected · Waiting…' })
    send('{"reply":"')
    const button = await screen.findByRole('button', {
      name: 'Receiving reply…',
    })
    expect(button.textContent).toContain('10 B')
    send('Partial')
    await waitFor(() => expect(button.textContent).toContain('17 B'))
    expect(screen.queryByText(/Partial/)).toBeNull()
    fireEvent.click(screen.getByText('Cancel'))
    await screen.findByText('Send to AI')
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      'Weekly team throughput',
    )
    fireEvent.click(screen.getByText('Send to AI'))
    await screen.findByRole('button', { name: 'Connected · Waiting…' })
    send('{"reply":"')
    await screen.findByText('10 B')
    send('Compare weeks.","nextQuestion":"Which weeks?","plan":{}}')
    stream!.enqueue(new TextEncoder().encode('data: [DONE]\n\n'))
    await screen.findByText('Compare weeks.')
    expect(screen.queryByText('10 B')).toBeNull()
    expect(request).toHaveBeenCalledTimes(2)
  },
)

test('drops an expired remembered sign-in', () => {
  localStorage.setItem(
    markerKey,
    JSON.stringify({
      sessionId: crypto.randomUUID(),
      expires_at: new Date(0).toISOString(),
    }),
  )
  expect(restoreLogin()).toBeNull()
  expect(localStorage.getItem(markerKey)).toBeNull()
})

test('title-only plans distinguish existing measures from suggestions and compare like periods', () => {
  const labels = parseTitles(
    'Quarterly sales trend\nKPI: Revenue\nChart: revenue\nContribution margin\n',
  )
  expect(labels).toHaveLength(3)
  expect(labels[0]).toEqual({ name: 'Revenue', sources: ['KPI', 'Chart'] })
  const seed = insightSeed(labels)
  expect(seed.plan.counter).toBe('Contribution margin')
  expect(seed.plan.cost).toContain('Chart on the dashboard')
  const context = JSON.parse(plannerContext([seed], 'Why?', 'Compare sales'))
  expect(context.recent).toEqual([])
  expect(JSON.stringify(context)).not.toMatch(/sources|archivedTraps/)
  const items = seed.plan.takeaways!
  const trend = items.find((item) => item.name === 'Quarterly sales trend')!
  expect(trend.check).toContain('unfinished period')
  expect(chartPrompt('Revenue', trend, labels)).toContain('comparison view')
  const extra = items.find((item) => item.kind === 'counter')!
  expect(chartPrompt('Revenue', extra, labels)).toContain(
    'proposed countermeasure',
  )
  expect(chartPrompt('Revenue', items[0], labels)).toContain('diagnostic chart')
})

async function startTitles(value: string) {
  fireEvent.click(screen.getByText('Start from dashboard titles'))
  fireEvent.change(await screen.findByLabelText('Chart and KPI titles'), {
    target: { value },
  })
  fireEvent.click(screen.getByText('Show measures and traps'))
}

test('dashboard titles seed local traps, synchronize diagrams and preserve the draft on focus changes', async () => {
  const request = vi.fn()
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<DashboardPlanner />)
  await startTitles(
    'Sales by Genre\nProfit by State\nQuarterly Sales Trend\nRenewal rate',
  )
  expect(screen.getByText('4 dashboard measures · View titles')).toBeTruthy()
  expect(screen.getByText('Dashboard starting point')).toBeTruthy()
  expect(screen.getByText('Download plan')).toBeTruthy()
  expect(document.querySelector('.planner-lead h3')?.textContent).toContain(
    'largest genre',
  )
  const full = document.querySelector('#planner-review')!
  const preview = document.querySelector('.planner-preview')!
  expect(full.querySelector('.force-lines')?.textContent).toContain(
    'On dashboard',
  )
  const counter = full.querySelector('[data-suggested="true"]')!
  expect(counter.textContent).toBe('Contribution margin')
  fireEvent.click(counter)
  expect(preview.querySelector('[aria-pressed="true"]')?.textContent).toBe(
    'Contribution margin',
  )
  fireEvent.click(screen.getByLabelText('Preview Profit by State'))
  expect(full.querySelector('.force-question small')?.textContent).toBe(
    'Profit by State · On dashboard',
  )
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Private draft' } })
  fireEvent.click(screen.getByLabelText('Copy prompt — Profit by State'))
  await screen.findByText('Prompt copied.')
  expect(writeText.mock.calls[0][0]).toContain('profit by genre')
  expect(writeText.mock.calls[0][0]).not.toMatch(
    /Private draft|Quarterly Sales Trend|Golden/,
  )
  fireEvent.change(screen.getByRole('combobox'), {
    target: { value: 'Renewal rate' },
  })
  expect(box.value).toBe('Private draft')
  expect(document.querySelector('.planner-lead')?.textContent).toContain(
    'eligibility rule',
  )
  if (signup) {
    fireEvent.click(screen.getByText('Explore traps and countermeasures'))
    expect(box.value).toBe('Private draft')
    fireEvent.change(box, { target: { value: '' } })
    fireEvent.click(screen.getByText('Explore traps and countermeasures'))
    expect(box.value).toMatch(/Which countermeasures/)
  }
  expect(request).not.toHaveBeenCalled()
})

test('dismissal stays with a plan across guided turns, undo and reload, preserving context but filtering export', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const page = render(<DashboardPlanner />)
  if (signup) disableAI()
  await startTitles('Renewal rate\nAverage spend')
  const name = 'A changing denominator'
  fireEvent.click(screen.getByLabelText('Dismiss first trap — ' + name))
  expect(screen.getByText('Archived traps (1)')).toBeTruthy()
  expect(document.querySelector('.force-checks')).toBeNull()
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Renew contracts' },
  })
  fireEvent.click(screen.getByText('Continue'))
  expect(screen.queryByRole('combobox')).toBeNull()
  const { active } = JSON.parse(
    localStorage.getItem('focusedobjective.dashboard-planner.v1')!,
  )
  expect(plannerContext(active, 'What next?', 'Check')).toContain(name)
  fireEvent.click(screen.getByText('View plan'))
  fireEvent.click(screen.getByText('Copy plan'))
  await screen.findByText('Plan copied.')
  expect(writeText.mock.calls[0][0]).not.toContain(name)
  fireEvent.click(screen.getByText('Back to chat'))
  fireEvent.click(screen.getByText('Undo last answer'))
  page.unmount()
  render(<DashboardPlanner />)
  expect(screen.getByRole('combobox')).toBeTruthy()
  fireEvent.click(screen.getByText('Archived traps (1)'))
  fireEvent.click(screen.getByLabelText('Restore — ' + name))
  expect(screen.getByText('Trap · ' + name)).toBeTruthy()
  expect(document.querySelector('.force-checks')).toBeTruthy()
  expect(screen.queryByText('Archived traps (1)')).toBeNull()
})

test('only the hosted usage frame receives the separate embed session', async () => {
  const expires_at = new Date(Date.now() + 60000).toISOString()
  const login = { token: 'a'.repeat(43), expires_at }
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ data: { token: 'usage.only.token', expires_at } }),
    )
  vi.stubGlobal('fetch', request)
  render(<PlannerUsage login={login} />)
  fireEvent.click(screen.getByText('AI usage'))
  const frame = screen.getByTitle<HTMLIFrameElement>('UsageTap AI usage')
  expect(screen.getByRole('dialog', { name: 'AI usage' }).contains(frame)).toBe(
    true,
  )
  const params = new URL(frame.src).searchParams
  expect(params.get('session_bootstrap')).toBe('1')
  expect(params.get('type')).toBe('usage')
  expect(params.get('format')).toBe('compact')
  expect(params.get('payg-layout')).toBe('plain')
  expect(params.get('currency-decimal-places')).toBe('4')
  expect(frame.src).not.toContain(login.token)
  const source = frame.contentWindow!
  const send = vi.spyOn(source, 'postMessage')
  const data = { type: 'usagetap:widget-ready' }
  fireEvent(
    window,
    new MessageEvent('message', {
      source,
      origin: 'https://other.example',
      data,
    }),
  )
  fireEvent(
    window,
    new MessageEvent('message', { source: window, origin, data }),
  )
  expect(request).not.toHaveBeenCalled()
  fireEvent(window, new MessageEvent('message', { source, origin, data }))
  await waitFor(() =>
    expect(send).toHaveBeenCalledWith(
      { type: 'usagetap:session', token: 'usage.only.token' },
      origin,
    ),
  )
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
    action: 'renew_embed',
    token: login.token,
  })
  fireEvent(
    window,
    new MessageEvent('message', {
      source,
      origin,
      data: { type: 'usagetap:widget-size', height: 387 },
    }),
  )
  expect(Number(frame.height)).toBeGreaterThanOrEqual(320)
  fireEvent.click(screen.getByRole('button', { name: 'Refresh usage' }))
  const next = screen.getByTitle<HTMLIFrameElement>('UsageTap AI usage')
  expect(next).not.toBe(frame)
  expect(screen.getByText('Loading AI usage…').style.height).toBe('387px')
  fireEvent(
    window,
    new MessageEvent('message', {
      source: next.contentWindow,
      origin,
      data: { type: 'usagetap:widget-error' },
    }),
  )
  fireEvent.click(screen.getByText('Retry'))
  expect(screen.getByText('Loading AI usage…')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Close AI usage' }))
  expect(screen.queryByTitle('UsageTap AI usage')).toBeNull()
  fireEvent.click(screen.getByText('AI usage'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('save and start new keeps both conversations across switches and reloads', () => {
  const page = render(<DashboardPlanner />)
  if (signup) disableAI()
  fireEvent.click(screen.getByText('Weekly team throughput'))
  fireEvent.click(screen.getByText('Save and start new'))
  page.unmount()
  const second = render(<DashboardPlanner />)
  expect(screen.getByText('Saved plans (1)')).toBeTruthy()
  if (signup) disableAI()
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
  if (signup) disableAI()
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
  if (signup) disableAI()
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Our existing decision' } })
  fireEvent.click(screen.getByText(starters[0].prompt))
  expect(box.value).toBe('Our existing decision')
  fireEvent.click(screen.getByText('Continue'))
  page.unmount()
  window.history.replaceState({}, '', '/dashboard-planner?example=sales')
  render(<DashboardPlanner />)
  expect(screen.getByText(/Your saved plan is open/)).toBeTruthy()
  fireEvent.click(screen.getByText('View plan'))
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).toContain('Our existing decision')
})

test('a training decision produces a usable guided brief with missing feedback visible', () => {
  render(<DashboardPlanner />)
  if (signup) disableAI()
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
  if (signup) disableAI()
  fireEvent.click(screen.getByText('Seven-day PR merge rate'))
  expect(
    screen.getByRole('button', {
      name: 'Share of PRs merged within seven days',
    }),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'View plan' }))
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(screen.getByText('A different mix of work')).toBeTruthy()
  page.unmount()
  render(<DashboardPlanner />)
  expect(
    screen.getByRole('button', {
      name: 'Share of PRs merged within seven days',
    }),
  ).toBeTruthy()
  fireEvent.click(screen.getByText('View plan'))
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
    expect(request).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByText('Sign up or sign in for AI'))
    const frame = await screen.findByTitle<HTMLIFrameElement>(
      'Login (for AI access)',
    )
    expect(frame.src).toBe(signup)
    expect(request.mock.calls[2][0]).toBe(request.mock.calls[0][0])
    expect(request.mock.calls[2][1].body).toBeUndefined()
    const post = vi.spyOn(frame.contentWindow!, 'postMessage')
    fireEvent.load(frame)
    expect(post).toHaveBeenCalledWith(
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
    expect(post).toHaveBeenCalledWith(
      { type: 'usagetap.customerSignup.requestGateway' },
      origin,
    )
    expect(request).toHaveBeenCalledTimes(3)
    const respond = (changes: object, reply: string, nextQuestion: string) => {
      request
        .mockResolvedValueOnce(
          Response.json({ data: { ...login, token: 'fixture.embed.token' } }),
        )
        .mockResolvedValueOnce(
          Response.json({
            data: {
              balances: { allocationCreditUsd: 4, purchasedCreditUsd: 0 },
            },
          }),
        )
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
    fireEvent.click(await screen.findByText('Send to AI'))
    await screen.findByRole('textbox', { name: 'What changed?' })
    const discussion = screen.getByRole('button', {
      name: 'Discuss in chat — Response bias',
    })
    fireEvent.click(discussion)
    const draft = screen.getByRole<HTMLTextAreaElement>('textbox')
    expect(draft.value).toBe('Who did we miss? How can I test this?')
    fireEvent.change(draft, { target: { value: 'Keep my draft' } })
    fireEvent.click(discussion)
    expect(draft.value).toBe('Keep my draft')
    fireEvent.change(draft, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'View plan' }))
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
    respond(
      {
        measure: 'Verified changes',
        why: 'Count verified outcomes.',
        counter: null,
        cost: null,
      },
      'Review a sample.',
      '',
    )
    fireEvent.click(screen.getByText('Send to AI'))
    await screen.findByText('✓ Your plan is ready to review')
    const sent = JSON.parse(
      JSON.parse(request.mock.calls[10][1].body).messages[1].content,
    )
    expect(sent.question).toBe('What should the main measure be instead?')
    expect(sent.recent[0].answer).toBe('Training application rate')
    expect(sent.plan.measure).toBe(plan.measure)
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    fireEvent.click(screen.getByText('Copy plan'))
    await screen.findByText('Plan copied.')
    expect(writeText.mock.calls[0][0]).toContain('Verified changes')
    expect(writeText.mock.calls[0][0]).toContain(plan.counter)
    expect(writeText.mock.calls[0][0]).toContain(plan.cost)
    expect(writeText.mock.calls[0][0]).toContain('Response bias')
    fireEvent.click(screen.getByText('Data brief'))
    fireEvent.click(screen.getByText('Refine in chat'))
    expect(box.value).toContain('prioritized data brief')
    expect(request).toHaveBeenCalledTimes(11)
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
    fireEvent.click(screen.getByText('Sign up or sign in for AI'))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByTitle('Login (for AI access)')).toBeNull()
    disableAI()
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
      'Review speed',
    )
  },
)

test('Enter continues, Ctrl+Enter replaces the selection with a newline and composition never submits', () => {
  render(<DashboardPlanner />)
  if (signup) disableAI()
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

test('the balance restores previous checks in both diagrams without sending', () => {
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
      {
        ...turn,
        plan: { ...plan, counter: 'Older check', measure: 'Initial KPI' },
      },
      {
        ...turn,
        retired: ['Initial KPI'],
        replacements: [{ from: 'Initial KPI', to: plan.measure }],
      },
    ]),
  )
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<DashboardPlanner />)
  expect(
    document.querySelectorAll(
      '[aria-label="Working plan"] .force-column button',
    ),
  ).toHaveLength(6)
  expect(screen.getByRole('button', { name: 'Copy image' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Older check' })).toBeTruthy()
  expect(
    document.querySelectorAll('.planner-preview .counter button'),
  ).toHaveLength(3)
  fireEvent.click(screen.getByRole('button', { name: 'View plan' }))
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(
    screen.getByText('Measures (2)', { selector: '.balance-measure strong' }),
  ).toBeTruthy()
  expect(
    screen.getByText('Countermeasures (4)', {
      selector: '.balance-counter strong',
    }),
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Initial KPI' })).toBeNull()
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
  if (screen.queryByText('Back to chat'))
    fireEvent.click(screen.getByText('Back to chat'))
  const draft = screen.getByRole<HTMLTextAreaElement>('textbox').value
  fireEvent.click(screen.getByText('View plan'))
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
  ).toHaveLength(6)
  expect(
    document.querySelectorAll(
      '[aria-label="Working plan"] .force-diagram > svg:first-child path',
    ),
  ).toHaveLength(6)
  fireEvent.click(screen.getByRole('button', { name: 'Production rollbacks' }))
  expect(screen.getByText(/notice first/)).toBeTruthy()
  expect(
    screen.getByRole('region', { name: 'Working plan' }).textContent,
  ).toContain('Older check')
  fireEvent.click(screen.getByRole('button', { name: 'Full plan' }))
  expect(screen.getByText('Current definition · ' + plan.measure)).toBeTruthy()
  expect(screen.getByText('Superseded definition — Initial KPI')).toBeTruthy()
  expect(
    screen.queryByRole('region', { name: 'Conversation history' }),
  ).toBeNull()
  expect(screen.getByRole('heading', { name: 'Data brief' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Measures' }))
  expect(
    screen.getByText('Countermeasures (4)', {
      selector: '.balance-counter strong',
    }),
  ).toBeTruthy()
  fireEvent.click(screen.getByText('Back to chat'))
  expect(
    screen
      .getByRole('region', { name: 'Conversation history' })
      .querySelectorAll('.planner-user'),
  ).toHaveLength(2)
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
      expect.objectContaining({ status: 200, finish: 'stop', tokens: 42 }),
      expect.stringContaining('Plan unchanged'),
    )
    expect(JSON.stringify(log.mock.calls)).not.toContain('PRIVATE_')
    expect(plannerErrors()).toHaveLength(2)
    expect(plannerErrors()[0]).toContain(
      'HTTP 200 · finish length · 42 output tokens',
    )
    expect(JSON.stringify(plannerErrors())).not.toContain('PRIVATE_')
  } finally {
    log.mockRestore()
  }
})

test('chat keeps the full diagram above secondary actions and separates review from the draft', () => {
  render(<DashboardPlanner />)
  expect(
    [...document.querySelectorAll('.planner-metrics button')].map(
      (button) => button.textContent,
    ),
  ).toEqual([
    'Revenue',
    'New signups',
    'Page views',
    'Followers',
    'App downloads',
    'Active users',
  ])
  expect(screen.getByText('Example · Revenue')).toBeTruthy()
  if (signup) disableAI()
  fireEvent.click(screen.getByText('New signups'))
  const box = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.change(box, { target: { value: 'Keep my draft' } })
  const diagram = screen.getByRole('region', { name: 'Working plan' })
  expect(diagram.querySelector('.force-paper')).toBeTruthy()
  expect(
    diagram.compareDocumentPosition(screen.getByText('Undo last answer')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByText('Copy plan')).toBeNull()
  expect(screen.queryByText('Delete current plan')).toBeNull()
  fireEvent.click(screen.getByText('View plan'))
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getByText('Copy plan')).toBeTruthy()
  fireEvent.click(screen.getByText('Back to chat'))
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe(
    'Keep my draft',
  )
})

test('a typed KPI keeps its own illustrative sketch after a clarification', () => {
  const topic = 'Merged Pull Requests for a SaaS product'
  localStorage.setItem(
    'focusedobjective.dashboard-planner.v1',
    JSON.stringify([
      {
        ai: true,
        question: 'Which KPI?',
        answer: topic,
        plan: { topic },
        nextQuestion: 'What should improve for users?',
      },
    ]),
  )
  render(<DashboardPlanner />)
  const counter = 'Share of merges reverted within seven days'
  expect(
    screen.getAllByRole('button', { name: counter }).length,
  ).toBeGreaterThan(0)
  expect(screen.getByText(/Illustrative only/)).toBeTruthy()
  expect(
    localStorage.getItem('focusedobjective.dashboard-planner.v1'),
  ).not.toContain(counter)
})
