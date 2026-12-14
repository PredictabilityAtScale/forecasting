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
import { ask, origin, readLogin, signOut, signup } from '#/lib/planner/gateway'
import { starters, starterFor } from '#/lib/planner/starters'
import type { Turn, Plan } from '#/lib/planner/engine.mjs'
import type { Login } from '#/lib/planner/gateway'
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
const views = ['Overview', 'Takeaways', 'Data brief'] as const
function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([text], { type: 'text/markdown;charset=utf-8' }),
  )
  link.download = name + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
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
  const field = nextField(plan)
  const prompt =
    ai && last?.ai
      ? last.nextQuestion || 'What would you like to refine?'
      : question(plan) || (ai ? 'What would you like to refine?' : '')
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
    input.current?.focus()
  }
  async function submit() {
    if (busy || !ready) return
    if (ai && !login) {
      setShowLogin(true)
      return
    }
    const answer = draft.trim()
    if (!answer) return
    const controller = new AbortController()
    pending.current = controller
    setError('')
    setBusy(true)
    try {
      let turn: Turn
      if (ai && login) turn = await ask(login, context, controller.signal)
      else if (field)
        turn = {
          ai: false,
          answer,
          question: prompt,
          plan: answerPlan(plan, field, answer),
        }
      else return
      if (controller.signal.aborted) return
      save([...turns, turn])
      setDraft('')
      if (!last) setView('Overview')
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
  const exportText = planMarkdown(plan, last?.ai ? last.nextQuestion : prompt)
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
          aria-label="Planning conversation"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="planner-eyebrow">
              <MessageCircle size={16} />
              {ai ? 'AI coach' : 'Guided questions'}
            </div>
            {signup && !last?.ai && (
              <button
                disabled={busy}
                onClick={() => {
                  setAi(!ai)
                  setShowLogin(false)
                  setError('')
                }}
              >
                {ai ? 'Use guided questions' : 'Switch to AI coach'}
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
          {last && (
            <details className="mt-4">
              <summary>Conversation ({turns.length})</summary>
              <div className="max-h-64 overflow-y-auto">
                {turns.map((t, i) => (
                  <div key={i} className="planner-row">
                    <strong>{t.question}</strong>
                    <p>{t.answer}</p>
                    {t.reply && <p>{t.reply}</p>}
                  </div>
                ))}
              </div>
            </details>
          )}
          {last?.reply && (
            <p className="mt-5" aria-live="polite">
              {last.reply}
            </p>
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
              <textarea
                ref={input}
                value={draft}
                id="idea"
                rows={4}
                maxLength={800}
                disabled={!ready || busy}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={
                  last
                    ? 'Your answer…'
                    : 'Describe a goal, decision or concern…'
                }
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  className="planner-primary"
                  disabled={
                    !ready || busy || (!(ai && !login) && !draft.trim())
                  }
                >
                  {busy
                    ? 'Working…'
                    : ai
                      ? login
                        ? 'Send to AI'
                        : 'Sign in for AI'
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
                <details className="mt-4">
                  <summary>What goes to AI?</summary>
                  <p>
                    Sending uses AI credit. UsageTap receives your message,
                    current plan and up to four recent AI exchanges. Leave out
                    personal or confidential records.
                  </p>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">
                    {context}
                  </pre>
                </details>
              ) : (
                <p className="mt-3 text-sm">
                  Guided answers stay in this browser. No AI credit needed.
                </p>
              )}
            </form>
          ) : (
            <p className="mt-6 font-bold">
              Your draft is ready. Review the data brief and agree on the next
              check.
            </p>
          )}
          {showLogin && ai && !login && (
            <iframe
              ref={frame}
              title="Sign in to AI coaching"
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
                  if (
                    draft.trim() &&
                    !window.confirm(
                      'Replace your unsent draft with the previous answer?',
                    )
                  )
                    return
                  save(turns.slice(0, -1))
                  setDraft(last.answer)
                  setView('Overview')
                }}
              >
                <Undo2 size={15} /> Undo last answer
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
          aria-label="Working plan"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="display-title text-2xl font-bold">
              {last ? 'Your working plan' : 'Example · ' + example.domain}
            </h2>
            {last && (
              <button onClick={() => download('dashboard-plan', exportText)}>
                <Download size={16} /> Download plan
              </button>
            )}
          </div>
          {!last ? (
            <div>
              {[
                ['A measure that fits the decision', example.measure],
                ['A check on the cost', example.counter + '. ' + example.cost],
                ['A trap to test', example.risk + ' ' + example.check],
                ['A data brief', example.inputs],
              ].map(([title, body], i) => (
                <div className="planner-row flex gap-4" key={title}>
                  <span className="planner-number">0{i + 1}</span>
                  <div>
                    <strong>{title}</strong>
                    <p>{body}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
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
                          'Prioritize the data brief. Which fields do we need first, what can we derive, and what still needs verification?',
                        )
                      }
                    >
                      Refine the brief in chat
                    </button>
                  )}
                </>
              ) : view === 'Takeaways' ? (
                <>
                  {planEntries(plan).map(
                    ([label, value]) =>
                      Array.isArray(value) && (
                        <div key={label} className="planner-row">
                          <h3 className="planner-eyebrow">{label}</h3>
                          {value.map((item) => (
                            <details key={item.name} className="mt-3" open>
                              <summary>{item.name}</summary>
                              <p>{item.why}</p>
                              <p>
                                <strong>Check </strong>
                                {item.check}
                              </p>
                              <p>
                                <strong>Discuss </strong>
                                {item.question}
                              </p>
                              {ai && (
                                <button
                                  onClick={() =>
                                    suggest(item.name + ' — ' + item.question)
                                  }
                                >
                                  Discuss in chat
                                </button>
                              )}
                            </details>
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
                          'What other useful measures, countermeasures or traps could change this decision?',
                        )
                      }
                    >
                      Explore more measures and traps
                    </button>
                  )}
                </>
              ) : (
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
                        </div>
                      ))}
                    </div>
                  )}
                  {planEntries(plan).map(
                    ([label, value]) =>
                      typeof value === 'string' &&
                      ![
                        'Topic',
                        'Suggested KPI',
                        'Why',
                        'Countermeasure',
                        'What it protects',
                      ].includes(label) && (
                        <div key={label} className="planner-row">
                          <strong>{label}</strong>
                          <p>{value}</p>
                        </div>
                      ),
                  )}
                </>
              )}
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
