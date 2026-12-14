import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Compass,
  Download,
  MessageCircle,
  Undo2,
} from 'lucide-react'
import {
  answerPlan,
  briefEntries,
  briefMarkdown,
  nextField,
  planEntries,
  planMarkdown,
  plannerContext,
  question,
} from '#/lib/planner/engine.mjs'
import {
  ask,
  origin,
  readLogin,
  signOut,
  signup,
  signupAvailable,
} from '#/lib/planner/gateway'
import { starters, starterFor } from '#/lib/planner/starters'
import type { Turn, Plan, Takeaway } from '#/lib/planner/engine.mjs'
import type { Login } from '#/lib/planner/gateway'
import { showBalance } from '#/lib/planner/balance.mjs'
import '#/lib/planner/balance.css'
import '../planner.css'

export const Route = createFileRoute('/dashboard-planner')({
  head: () => ({
    meta: [
      { title: 'Dashboard Planner | Focused Objective' },
      {
        name: 'description',
        content:
          'Choose measures, test for unintended consequences and build a data brief before you build a dashboard.',
      },
    ],
  }),
  component: DashboardPlanner,
})
const storageKey = 'focusedobjective.dashboard-planner.v1'
const views = ['Overview', 'Measures', 'Data brief', 'Full plan'] as const
function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([text], { type: 'text/markdown;charset=utf-8' }),
  )
  link.download = name + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Insight({
  item,
  expanded = false,
  discuss,
}: {
  item: Takeaway
  expanded?: boolean
  discuss?: (text: string) => void
}) {
  const kind = { measure: 'Measure', counter: 'Countermeasure', trap: 'Trap' }[
    item.kind
  ]
  return (
    <details className="mt-3" open={expanded}>
      <summary>
        {!expanded && kind + ' · '}
        {item.name}
      </summary>
      <p>{item.why}</p>
      <p>
        <strong>Check </strong>
        {item.check}
      </p>
      <p>
        <strong>Discuss </strong>
        {item.question}
      </p>
      {discuss && (
        <button
          aria-label={'Discuss in chat — ' + item.name}
          onClick={() => discuss(item.name + ' — ' + item.question)}
        >
          Discuss in chat
        </button>
      )}
    </details>
  )
}

export function DashboardPlanner() {
  const [turns, setTurns] = useState<Turn[]>([])
  const [ready, setReady] = useState(false)
  const [draft, setDraft] = useState('')
  const [example, setExample] = useState(starters[0])
  const [requested, setRequested] = useState(false)
  const [ai, setAi] = useState(Boolean(signup))
  const [login, setLogin] = useState<Login | null>(null)
  const [showLogin, setShowLogin] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [storageWarning, setStorageWarning] = useState('')
  const [view, setView] = useState<(typeof views)[number]>('Overview')
  const input = useRef<HTMLTextAreaElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const pending = useRef<AbortController | null>(null)
  const last = turns.at(-1)
  const plan: Plan = last?.plan ?? {}
  const [edit, setEdit] = useState<{ field: string; draft: string }>()
  const [copyStatus, setCopyStatus] = useState('')
  const hasPair = Boolean(plan.measure && plan.counter)
  const balance = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLElement>(null)
  const chat = useRef<HTMLElement>(null)
  const field = edit?.field ?? last?.followUp ?? nextField(plan)
  const finished =
    !!last && !edit && (ai ? last.ai && !last.nextQuestion : !field)
  const openQuestion = last?.ai
    ? last.nextQuestion
    : question(plan, last?.followUp)
  function showPlan() {
    review.current?.focus()
    review.current?.scrollIntoView({ block: 'start' })
  }
  function returnToChat() {
    chat.current?.scrollIntoView({ block: 'start' })
    input.current?.focus({ preventScroll: true })
  }
  function revise(key: string) {
    setEdit({ field: key, draft })
    setDraft('')
    setError('')
    requestAnimationFrame(returnToChat)
  }
  const prompt = edit
    ? question(plan, edit.field)
    : ai && last?.ai
      ? last.nextQuestion || 'What would you like to refine?'
      : question(plan, field) || (ai ? 'What would you like to refine?' : '')
  const context = plannerContext(turns, prompt, draft.trim())
  useEffect(() => {
    const starter = starterFor(
      new URLSearchParams(window.location.search).get('example'),
    )
    if (starter) {
      setExample(starter)
    }
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const history = JSON.parse(saved)
        if (
          !Array.isArray(history) ||
          !history.every((t) => t?.plan && typeof t.answer === 'string')
        )
          throw Error()
        setTurns(history)
        if (history.length) {
          setAi(Boolean(signup && history.at(-1).ai))
          const original = starters.find(
            (item) => item.prompt === history[0].answer,
          )
          if (!starter && original) setExample(original)
          if (starter && history[0].answer !== starter.prompt)
            setRequested(true)
        } else if (starter) setDraft(starter.prompt)
      } else if (starter) setDraft(starter.prompt)
    } catch {
      setStorageWarning(
        'Could not restore this plan. Download a copy before leaving.',
      )
    }
    setReady(true)
    function receive(event: MessageEvent) {
      const session = readLogin(event, frame.current?.contentWindow ?? null)
      if (session) {
        setLogin(session)
        setShowLogin(false)
        setError('')
      }
    }
    window.addEventListener('message', receive)
    return () => {
      window.removeEventListener('message', receive)
      pending.current?.abort()
    }
  }, [])
  function save(history: Turn[]) {
    setTurns(history)
    setEdit(undefined)
    setCopyStatus('')
    setError('')
    try {
      if (history.length)
        localStorage.setItem(storageKey, JSON.stringify(history))
      else localStorage.removeItem(storageKey)
      setStorageWarning('')
    } catch {
      setStorageWarning(
        'Browser storage unavailable. Download your plan before leaving.',
      )
    }
  }
  function suggest(text: string) {
    if (busy) return
    if (draft.trim())
      setError(
        'Your draft is still here. Clear it to choose a different question.',
      )
    else {
      setDraft(text)
      setError('')
    }
    returnToChat()
  }
  const discussPattern = useRef(suggest)
  useEffect(() => {
    discussPattern.current = suggest
  })
  useEffect(() => {
    if (!balance.current) return
    if (last && hasPair) {
      showBalance(
        balance.current,
        last.plan,
        ai ? (text) => discussPattern.current(text) : undefined,
        turns,
        view === 'Overview',
      )
    } else {
      showBalance(
        balance.current,
        {
          measure: example.measure,
          why: example.why,
          counter: example.counter,
          cost: example.cost,
          takeaways: [
            {
              kind: 'trap',
              name: example.trap,
              why: example.risk,
              check: example.check,
              question: example.question,
            },
          ],
        },
        undefined,
        [],
        true,
      )
    }
  }, [turns, last, ai, view, example, hasPair])
  async function submit() {
    if (busy || !ready) return
    const answer = draft.trim()
    if (!answer && !(ai && !login)) return
    if (!ai && last && !edit) {
      if (
        /^(show (me )?(my |the )?plan|recap|summary|finish|done)[.!?]?$/i.test(
          answer,
        )
      ) {
        setDraft('')
        showPlan()
        return
      }
      if (
        /^why( (this|that|the)( measure| kpi| countermeasure| check)?)?\??$/i.test(
          answer,
        )
      ) {
        setDraft('')
        setError([plan.why, plan.cost].filter(Boolean).join(' '))
        return
      }
    }
    const controller = new AbortController()
    pending.current = controller
    setError('')
    setBusy(true)
    try {
      if (ai && !login) {
        const available = await signupAvailable(
          window.location.origin,
          controller.signal,
        ).catch(() => false)
        if (controller.signal.aborted) return
        setShowLogin(available)
        if (!available)
          setError(
            last?.ai
              ? 'AI sign-in is unavailable on this site. Your plan is saved in this browser. Try again later.'
              : 'AI sign-in is unavailable on this site. Choose “Use guided questions” to continue without signing in.',
          )
        return
      }
      let turn: Turn
      if (ai && login) turn = await ask(login, context, controller.signal)
      else if (field)
        turn = {
          ai: false,
          field,
          followUp:
            field === 'measure'
              ? 'why'
              : field === 'counter'
                ? 'cost'
                : undefined,
          answer,
          question: prompt,
          plan: answerPlan(plan, field, answer),
        }
      else return
      if (controller.signal.aborted) return
      save([...turns, edit && ai ? { ...turn, field: edit.field } : turn])
      setDraft(edit?.draft ?? '')
      const complete = turn.ai
        ? !turn.nextQuestion
        : !turn.followUp && !nextField(turn.plan)
      if (!last || complete) setView('Overview')
      requestAnimationFrame(complete ? showPlan : returnToChat)
    } catch (e) {
      if (!controller.signal.aborted) {
        const message =
          e instanceof Error ? e.message : 'Could not update the plan.'
        if (message.startsWith('Session expired')) setLogin(null)
        setError(message)
      }
    } finally {
      setBusy(false)
      pending.current = null
    }
  }
  const entries = planEntries(plan)
  const exportText = planMarkdown(plan, openQuestion)
  const revision = (key: string, label: string) => (
    <button
      disabled={busy || !!edit || !!last?.followUp}
      onClick={() => revise(key)}
    >
      {label}
    </button>
  )
  return (
    <main className="fo-planner mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7">
        <div className="planner-eyebrow">
          <Compass size={17} /> Metric tools
        </div>
        <h1 className="display-title mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
          Dashboard Planner
        </h1>
        <p className="mt-3 max-w-2xl text-lg">
          Choose what to measure, spot misleading wins and find out what data
          you need.
        </p>
        <Link
          to="/articles/$slug"
          params={{ slug: 'every-improvement-deserves-a-question-about-cost' }}
          target="_blank"
          rel="noopener noreferrer"
        >
          Read the article · Every improvement deserves a question about cost ↗
        </Link>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <section
          className="island-shell min-w-0 rounded-3xl p-5 sm:p-7"
          ref={chat}
          aria-label="Planning conversation"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="planner-eyebrow">
              <MessageCircle size={16} />
              {ai ? 'AI coach' : 'Guided questions'}
            </div>
            {last && (
              <button disabled={busy} onClick={showPlan}>
                View plan
              </button>
            )}
            {signup && !last?.ai && !edit && !last?.followUp && (
              <button
                disabled={busy}
                onClick={() => {
                  setAi(!ai)
                  setShowLogin(false)
                  setError('')
                }}
              >
                {ai ? 'Use guided questions' : 'Use AI coach with UsageTap'}
              </button>
            )}
            {login && (
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await signOut(login)
                    setLogin(null)
                  } catch {
                    setLogin(null)
                    setError(
                      'Disconnected locally. Could not confirm session revocation.',
                    )
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Sign out
              </button>
            )}
          </div>
          {turns.length > 1 && (
            <details className="mt-4">
              <summary>Earlier messages ({turns.length - 1})</summary>
              <div className="max-h-64 overflow-y-auto">
                {turns.slice(0, -1).map((t, i) => (
                  <div key={i} className="planner-row">
                    <strong>{t.question}</strong>
                    <p>{t.answer}</p>
                    {t.reply && <p>{t.reply}</p>}
                    {t.plan.measure && (
                      <small>
                        {t.plan.measure} — {t.plan.why}
                        <br />
                        {t.plan.counter} — {t.plan.cost}
                      </small>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
          {last &&
            (last.answer.length > 120 ? (
              <details className="mt-4">
                <summary>Your last message</summary>
                <p>{last.answer}</p>
              </details>
            ) : (
              <p className="planner-user">{last.answer}</p>
            ))}
          {last?.reply && (
            <p className="mt-5" aria-live="polite">
              {last.reply}
            </p>
          )}
          {last && ai && (
            <>
              {plan.measure && (
                <div className="planner-pair mt-4">
                  <div>
                    <strong>Suggested KPI</strong>
                    <h3>{plan.measure}</h3>
                    <p>{plan.why}</p>
                    {revision('measure', 'Change KPI')}
                  </div>
                  <div>
                    <strong>Countermeasure</strong>
                    <h3>{plan.counter}</h3>
                    <p>{plan.cost}</p>
                    {revision('counter', 'Change check')}
                  </div>
                </div>
              )}
              {!!plan.takeaways?.length && (
                <details className="mt-4">
                  <summary>
                    Coaching takeaways ({plan.takeaways.length}) · Traps (
                    {plan.takeaways.filter((t) => t.kind === 'trap').length})
                  </summary>
                  {plan.takeaways.map((item) => (
                    <Insight key={item.name} item={item} />
                  ))}
                </details>
              )}
              {plan.goal && <p>Goal — {plan.goal}</p>}
            </>
          )}
          {finished && (
            <div className="planner-row">
              <strong>Your draft is ready to review.</strong>
              <div className="flex flex-wrap gap-3">
                {revision('goal', 'Revise goal')}
                {revision('limit', 'Revise limit')}
                {revision('check', 'Revise next check')}
              </div>
            </div>
          )}
          {prompt ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <label htmlFor="idea" className="mt-6 block text-xl font-bold">
                {prompt}
              </label>
              {!last && ai && (
                <p className="mt-2">
                  Start with a decision or a problem. The AI coach will help you
                  choose a measure, check what could get worse and build a data
                  brief.
                </p>
              )}
              <textarea
                ref={input}
                value={draft}
                id="idea"
                rows={4}
                maxLength={800}
                disabled={!ready || busy}
                aria-describedby="planner-keys"
                onKeyDown={(e) => {
                  if (
                    e.key !== 'Enter' ||
                    e.nativeEvent.isComposing ||
                    e.keyCode === 229 ||
                    e.shiftKey ||
                    e.altKey ||
                    e.metaKey
                  )
                    return
                  e.preventDefault()
                  const box = e.currentTarget
                  if (e.ctrlKey) {
                    if (
                      box.value.length -
                        (box.selectionEnd - box.selectionStart) <
                      box.maxLength
                    ) {
                      box.setRangeText(
                        '\n',
                        box.selectionStart,
                        box.selectionEnd,
                        'end',
                      )
                      setDraft(box.value)
                    }
                  } else if (!e.repeat && draft.trim()) {
                    box.form?.requestSubmit()
                  }
                }}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  last
                    ? 'Your answer…'
                    : 'Describe a goal, decision or concern…'
                }
              />
              <p id="planner-keys" className="-mt-2 mb-3 text-sm">
                Enter to {ai ? (login ? 'send' : 'sign in') : 'continue'} ·
                Ctrl+Enter or Shift+Enter for a new line
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className="planner-primary"
                  disabled={
                    !ready || busy || (!(ai && !login) && !draft.trim())
                  }
                >
                  {busy
                    ? ai && login
                      ? 'Thinking about the trade-off…'
                      : 'Working…'
                    : ai
                      ? login
                        ? 'Send to AI'
                        : 'Sign in with UsageTap'
                      : 'Continue'}
                  <ArrowRight size={16} />
                </button>
                {busy && pending.current && (
                  <button
                    type="button"
                    onClick={() => pending.current?.abort()}
                  >
                    Cancel
                  </button>
                )}
              </div>
              {ai ? (
                <>
                  <p className="mt-3 text-sm">
                    Each message you send uses AI credit.
                  </p>
                  <details className="mt-2">
                    <summary>What goes to AI?</summary>
                    <p>
                      UsageTap receives your message, current plan and up to
                      four recent AI exchanges. Leave out personal or
                      confidential records.
                    </p>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">
                      {context}
                    </pre>
                  </details>
                </>
              ) : (
                <p className="mt-3 text-sm">
                  Guided answers stay in this browser. No AI credit needed.
                </p>
              )}
            </form>
          ) : null}
          {showLogin && ai && !login && (
            <iframe
              ref={frame}
              title="UsageTap sign-in for AI coaching"
              className="mt-4 h-[26rem] w-full rounded-xl"
              src={signup}
              onLoad={() =>
                frame.current?.contentWindow?.postMessage(
                  { type: 'usagetap.customerSignup.requestGateway' },
                  origin,
                )
              }
            />
          )}
          {error && (
            <p role="alert" className="mt-3 font-bold">
              {error}
            </p>
          )}
          {storageWarning && <p role="alert">{storageWarning}</p>}
          {!last ? (
            <div className="planner-row">
              <strong>Try a starting point</strong>
              {starters.map((item) => (
                <button
                  className="planner-example"
                  key={item.id}
                  aria-pressed={draft === item.prompt}
                  onClick={() => {
                    if (
                      draft.trim() &&
                      !starters.some((s) => s.prompt === draft)
                    ) {
                      setError(
                        'Your draft is still here. Clear it first to try a different example.',
                      )
                      return
                    }
                    setExample(item)
                    setDraft(item.prompt)
                    setError('')
                    input.current?.focus()
                  }}
                >
                  <span className="planner-eyebrow">{item.domain}</span>
                  <span>{item.prompt}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="planner-row flex flex-wrap justify-between gap-3">
              {requested && turns[0].answer !== example.prompt && (
                <p>
                  Your saved plan is open. To try the {example.domain} example,
                  download your plan first, then choose Start over.
                </p>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  if (edit) {
                    setDraft(edit.draft)
                    setEdit(undefined)
                    setError('')
                    return
                  }
                  if (
                    draft.trim() &&
                    !window.confirm(
                      'Replace your unsent draft with the previous answer?',
                    )
                  )
                    return
                  const prior = turns.slice(0, -1)
                  save(prior)
                  if (
                    last.field &&
                    (last.ai ||
                      last.field !==
                        (prior.at(-1)?.followUp ??
                          nextField(prior.at(-1)?.plan ?? {})))
                  )
                    setEdit({ field: last.field, draft: '' })
                  setDraft(last.answer)
                  setView('Overview')
                }}
              >
                <Undo2 size={15} /> {edit ? 'Cancel edit' : 'Undo last answer'}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      'Clear this plan and its conversation from this browser?',
                    )
                  ) {
                    save([])
                    setDraft(requested ? example.prompt : '')
                    setRequested(false)
                    setView('Overview')
                    setAi(Boolean(signup))
                    setShowLogin(false)
                  }
                }}
              >
                Start over
              </button>
            </div>
          )}
          <p className="mt-4 text-xs">
            One conversation is saved in this browser. Download your plan to
            keep a copy.
          </p>
        </section>
        <section
          className="island-shell min-w-0 rounded-3xl p-5 sm:p-7"
          ref={review}
          tabIndex={-1}
          aria-label="Working plan"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="display-title text-2xl font-bold">
              {last ? 'Your working plan' : 'Example · ' + example.domain}
            </h2>
            {last && (
              <div className="flex flex-wrap gap-3">
                <button onClick={returnToChat}>Back to chat</button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(exportText)
                      setCopyStatus('Plan copied.')
                    } catch {
                      setCopyStatus(
                        'Copy unavailable. Download the plan instead.',
                      )
                    }
                  }}
                >
                  Copy plan
                </button>
                <button onClick={() => download('dashboard-plan', exportText)}>
                  <Download size={16} /> Download plan
                </button>
              </div>
            )}
          </div>
          {!last ? (
            <>
              <div ref={balance} />
              <details className="planner-row">
                <summary>Example data brief</summary>
                <p>{example.inputs}</p>
              </details>
            </>
          ) : (
            <>
              <p role="status">{copyStatus}</p>
              <p className="mt-3">
                {openQuestion
                  ? 'Still to decide — ' + openQuestion
                  : 'Review your draft, then return to chat to refine it.'}
              </p>
              <div className="planner-tabs">
                {views.map((v) => (
                  <button
                    key={v}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {view === 'Overview' && (
                <>
                  <p className="text-sm">{plan.decision || plan.topic}</p>
                  {!hasPair && (
                    <p className="mt-3">
                      <strong>Example · {example.domain}</strong> — Your sketch
                      will appear here once you have a measure and a
                      countermeasure.
                    </p>
                  )}
                  <div ref={balance} />
                </>
              )}
              {view === 'Measures' && hasPair && <div ref={balance} />}
              {view === 'Data brief' ? (
                <>
                  <button
                    onClick={() => download('data-brief', briefMarkdown(plan))}
                  >
                    <Download size={15} /> Download data brief
                  </button>
                  {briefEntries(plan).map(([title, value], i) => (
                    <div className="planner-row" key={i}>
                      <strong>{title}</strong>
                      <p className="whitespace-pre-line">{value}</p>
                    </div>
                  ))}
                  {ai && (
                    <button
                      className="mt-4"
                      onClick={() =>
                        suggest(
                          'Build a prioritized data brief for this decision. What can we use now, derive, connect, start collecting or investigate manually? Include the fields, one row per what, and which decision each check informs. Flag anything we need to verify.',
                        )
                      }
                    >
                      {plan.dataBrief?.length
                        ? 'Refine in chat'
                        : 'Build brief in chat'}
                    </button>
                  )}
                </>
              ) : view === 'Measures' ? (
                <>
                  {plan.measure && (
                    <div className="planner-pair">
                      {[
                        ['Suggested KPI', plan.measure, plan.why],
                        ['Countermeasure', plan.counter, plan.cost],
                      ].map(([label, title, why]) => (
                        <div key={label}>
                          <span className="planner-eyebrow">{label}</span>
                          <h3 className="mt-1 font-bold">{title}</h3>
                          <p>{why}</p>
                          {!ai &&
                            (label === 'Suggested KPI'
                              ? revision('measure', 'Change KPI')
                              : revision('counter', 'Change check'))}
                        </div>
                      ))}
                    </div>
                  )}

                  <nav
                    className="flex flex-wrap gap-3"
                    aria-label="Jump to coaching takeaways"
                  >
                    {entries.map(
                      ([label, value]) =>
                        Array.isArray(value) && (
                          <button
                            key={label}
                            onClick={() =>
                              document
                                .getElementById('planner-' + value[0].kind)
                                ?.focus()
                            }
                          >
                            {label} ({value.length})
                          </button>
                        ),
                    )}
                  </nav>
                  {entries.map(
                    ([label, value]) =>
                      Array.isArray(value) && (
                        <div
                          key={label}
                          id={'planner-' + value[0].kind}
                          tabIndex={-1}
                          className="planner-row"
                        >
                          <h3 className="planner-eyebrow">{label}</h3>
                          {value.map((item) => (
                            <Insight
                              key={item.name}
                              item={item}
                              expanded
                              discuss={ai ? suggest : undefined}
                            />
                          ))}
                        </div>
                      ),
                  )}
                  {!plan.takeaways?.length && (
                    <p>
                      Clarify the decision to identify traps and supporting
                      measures.
                    </p>
                  )}
                  {ai && (
                    <button
                      className="mt-4"
                      onClick={() =>
                        suggest(
                          'Bring out the takeaways from our plan. What other measures, countermeasures and traps could change our decision? Include how to test each one.',
                        )
                      }
                    >
                      Explore more measures and traps
                    </button>
                  )}
                </>
              ) : view === 'Full plan' ? (
                <>
                  {entries.map(([label, value]) => (
                    <div key={label} className="planner-row">
                      <strong>{label}</strong>
                      {Array.isArray(value) ? (
                        value.map((item) => (
                          <Insight key={item.name} item={item} expanded />
                        ))
                      ) : (
                        <p>{value || 'Still open'}</p>
                      )}
                    </div>
                  ))}
                  <h3 className="planner-row font-bold">Data brief</h3>
                  {briefEntries(plan).map(([label, body], i) => (
                    <div key={i} className="mt-3">
                      <strong>{label}</strong>
                      <p className="whitespace-pre-line">{body}</p>
                    </div>
                  ))}
                </>
              ) : null}
            </>
          )}
          <div className="planner-row">
            <strong>Want a second opinion?</strong>
            <p>
              Work through the measures and trade-offs with Focused Objective.
              Your plan stays here unless you share it.
            </p>
            <Link to="/book">Book a consultation →</Link>
          </div>
        </section>
      </div>
    </main>
  )
}
