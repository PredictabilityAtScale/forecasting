// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DashboardPlanner } from '../../routes/dashboard-planner'
import { ask, readLogin, origin, signup } from './gateway'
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
  expect(screen.getByText('Share of PRs merged within seven days')).toBeTruthy()
  fireEvent.click(screen.getByText('Takeaways'))
  expect(screen.getByText('A different mix of work')).toBeTruthy()
  page.unmount()
  render(<DashboardPlanner />)
  expect(screen.getByText('Share of PRs merged within seven days')).toBeTruthy()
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
  expect(request.mock.calls[1][1].headers.Authorization).toBe('Bearer metered')
  expect(JSON.parse(request.mock.calls[1][1].body).messages[1].content).toBe(
    context,
  )
  expect(briefMarkdown(turn.plan)).toContain('Verify availability')
  expect(briefMarkdown(turn.plan)).toContain('Revise exercises')
  if (signup) {
    render(<DashboardPlanner />)
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Training' },
    })
    fireEvent.click(screen.getByText('Sign in for AI'))
    const frame = screen.getByTitle<HTMLIFrameElement>('Sign in to AI coaching')
    expect(frame.src).toBe(signup)
    fireEvent(
      window,
      new MessageEvent('message', {
        origin,
        source: frame.contentWindow,
        data: event.data,
      }),
    )
    expect(await screen.findByText('Send to AI')).toBeTruthy()
    expect(request).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('textbox').getAttribute('disabled')).toBeNull()
  }
})
