import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Download,
  MessageCircle,
  LoaderCircle,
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
  workingPlan,
} from '#/lib/planner/engine.mjs'
import {
  ask,
  forgetLogin,
  markerKey,
  origin,
  plannerErrors,
  readLogin,
  rememberLogin,
  restoreLogin,
  signOut,
  signup,
  signupAvailable,
  usageToken,
} from '#/lib/planner/gateway'
import { createCreditNotice } from '#/lib/planner/credit-notice.mjs'
import {
  starters,
  starterFor,
  commonMetrics,
  domainMetrics,
} from '#/lib/planner/starters'
import type { Turn, Plan, Takeaway } from '#/lib/planner/engine.mjs'
import type { Login } from '#/lib/planner/gateway'
import { PlannerUsage } from '#/lib/planner/PlannerUsage'
import {
  discussionDraft,
  linkTrapCards,
  showBalance,
} from '#/lib/planner/balance.mjs'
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
type SavedPlan = { turns: Turn[]; savedAt: number }

function validHistory(value: unknown): value is Turn[] {
  return (
    Array.isArray(value) &&
    value.every((t) => t?.plan && typeof t.answer === 'string')
  )
}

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

function completePlan(turn: Turn) {
  return turn.ai ? !turn.nextQuestion : !turn.followUp && !nextField(turn.plan)
}

function PlannerErrors() {
  const [open, setOpen] = useState(false)
  const rows = open ? plannerErrors() : []
  return (
    <details
      className="mt-3"
      onToggle={(event) => {
        setOpen(event.currentTarget.open)
      }}
    >
      <summary>Planner errors</summary>
      <p>
        Up to 10 recent AI reply issues from this tab. Messages, replies and
        plan contents are excluded.
      </p>
      {rows.length ? (
        <ol>
          {rows.map((row, i) => (
            <li key={i} className="mt-2 text-sm">
              {row}
            </li>
          ))}
        </ol>
      ) : (
        <p>No issues recorded.</p>
      )}
    </details>
  )
}

function Insight({
  item,
  expanded = false,
  firstCheck = false,
  discuss,
}: {
  item: Takeaway
  expanded?: boolean
  firstCheck?: boolean
  discuss?: (text: string) => void
}) {
  const kind = { measure: 'Measure', counter: 'Countermeasure', trap: 'Trap' }[
    item.kind
  ]
  return (
    <details className={firstCheck ? 'mt-3 first-check' : 'mt-3'} open>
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
          type="button"
          onClick={() => discuss(discussionDraft(item))}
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
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([])
  const stored = useRef<string | null>(null)
  const [draft, setDraft] = useState('')
  const [example, setExample] = useState(commonMetrics[0])
  const [requested, setRequested] = useState(false)
  const [ai, setAi] = useState(Boolean(signup))
  const [login, setLogin] = useState<Login | null>(null)
  const checkCredit = useMemo(() => createCreditNotice(), [login])
  const remember = useRef<HTMLInputElement>(null)
  const [loginRequest, setLoginRequest] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [storageWarning, setStorageWarning] = useState('')
  const [view, setView] = useState<(typeof views)[number]>('Overview')
  const [reviewing, setReviewing] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const pending = useRef<AbortController | null>(null)
  const last = turns.at(-1)
  const plan: Plan = useMemo(() => workingPlan(turns), [turns])
  const [edit, setEdit] = useState<{ field: string; draft: string }>()
  const [copyStatus, setCopyStatus] = useState('')
  const hasPair = Boolean(plan.measure && plan.counter)
  const [arrived, setArrived] = useState(false)
  const dialogue = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const balance = useRef<HTMLDivElement>(null)
  const review = useRef<HTMLElement>(null)
  const heading = useRef<HTMLElement>(null)
  const field = edit?.field ?? last?.followUp ?? nextField(plan)
  const finished =
    !!last && !edit && (ai ? last.ai && !last.nextQuestion : !field)
  const openQuestion = last?.ai
    ? last.nextQuestion
    : question(plan, last?.followUp)
  const sample = starters.find(
    (item) =>
      item.prompt.toLowerCase() ===
      (turns[0]?.answer ?? draft.trim()).toLowerCase(),
  )
  const illustration = sample ?? commonMetrics[0]
  const customTopic = !hasPair && !sample ? turns[0]?.answer.trim() : undefined
  const localSketch = useMemo(
    () => (customTopic ? answerPlan({}, 'topic', customTopic) : undefined),
    [customTopic],
  )
  const exampleTitle = customTopic || illustration.prompt
  function jumpToDiagram() {
    review.current?.focus()
    review.current?.scrollIntoView({ block: 'start' })
  }
  function showPlan() {
    setView('Overview')
    setCopyStatus('')
    setReviewing(true)
    requestAnimationFrame(() => {
      review.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'start' })
    })
  }
  function returnToChat() {
    setReviewing(false)
    setView('Overview')
    requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: 'start' })
      input.current?.focus({ preventScroll: true })
    })
  }
  function revise(key: string) {
    setEdit({ field: key, draft })
    setDraft('')
    setError('')
    returnToChat()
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
      if (localStorage.getItem('planner.disableAI') === 'true') setAi(false)
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const data = JSON.parse(saved)
        // Older browsers may still have the original single conversation.
        const history = Array.isArray(data) ? data : data.active
        const savedItems = Array.isArray(data) ? [] : data.saved
        if (
          !validHistory(history) ||
          !Array.isArray(savedItems) ||
          !savedItems.every(
            (item) =>
              validHistory(item?.turns) &&
              item.turns.length &&
              Number.isFinite(item.savedAt),
          )
        )
          throw Error()
        stored.current = saved
        setSavedPlans(savedItems)
        setTurns(history)
        if (history.length) {
          const original = starters.find(
            (item) => item.prompt === history[0].answer,
          )
          if (!starter && original) setExample(original)
          setReviewing(completePlan(history[history.length - 1]))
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
    return () => pending.current?.abort()
  }, [])
  useEffect(() => {
    setLogin(restoreLogin())
    function changed(event: StorageEvent) {
      if (event.key !== markerKey && event.key !== null) return
      const saved = restoreLogin()
      setLogin((current) =>
        current &&
        'sessionId' in current &&
        current.sessionId !== saved?.sessionId
          ? null
          : current,
      )
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [])
  useEffect(() => {
    if (!login) return
    const timer = window.setTimeout(
      () => {
        forgetLogin(login)
        setLogin(null)
      },
      Date.parse(login.expires_at) - Date.now(),
    )
    return () => window.clearTimeout(timer)
  }, [login])
  useEffect(() => {
    if (!loginRequest) return
    async function receive(event: MessageEvent) {
      const session = readLogin(event, frame.current?.contentWindow ?? null)
      if (session) {
        window.removeEventListener('message', receive)
        const shouldRemember = remember.current?.checked
        let active: Login = session
        setError('')
        if (shouldRemember) {
          setBusy(true)
          try {
            active = await rememberLogin(session)
          } catch {
            setStorageWarning(
              'Signed in for this page only. Could not remember this login.',
            )
          } finally {
            setBusy(false)
          }
        }
        if (!frame.current || event.source !== frame.current.contentWindow)
          return
        setLogin(active)
        setLoginRequest(false)
      }
    }
    window.addEventListener('message', receive)
    frame.current?.scrollIntoView({ block: 'center' })
    return () => window.removeEventListener('message', receive)
  }, [loginRequest])
  function persist(active: Turn[], saved: SavedPlan[]) {
    try {
      if (localStorage.getItem(storageKey) !== stored.current) {
        setStorageWarning(
          'Saved plans changed in another tab or could not be read. Download this plan before reloading.',
        )
        return false
      }
      const value =
        active.length || saved.length ? JSON.stringify({ active, saved }) : null
      if (value) localStorage.setItem(storageKey, value)
      else localStorage.removeItem(storageKey)
      stored.current = value
      setStorageWarning('')
      return true
    } catch {
      setStorageWarning(
        'Could not save in this browser. Download your plan before leaving.',
      )
      return false
    }
  }
  function save(history: Turn[], saved = savedPlans, requireStorage = false) {
    if (!persist(history, saved) && requireStorage) return false
    setSavedPlans(saved)
    setTurns(history)
    setArrived(false)
    setEdit(undefined)
    setCopyStatus('')
    setError('')
    return true
  }
  function switchPlan(target?: SavedPlan, discard = false) {
    if (
      !discard &&
      (draft.trim() || edit?.draft.trim()) &&
      !window.confirm('Discard your unsent draft? Sent messages will be saved.')
    )
      return
    const saved = savedPlans.filter((item) => item !== target)
    if (!discard && turns.length) saved.unshift({ turns, savedAt: Date.now() })
    const history = target?.turns ?? []
    if (!save(history, saved, true)) return
    setDraft(!target && requested ? example.prompt : '')
    setExample(
      starters.find((item) => item.prompt === history[0]?.answer) ??
        (requested && !target ? example : commonMetrics[0]),
    )
    setRequested(false)
    setView('Overview')
    setLoginRequest(false)
    if (history.length && completePlan(history[history.length - 1])) showPlan()
    else returnToChat()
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
    if (preview.current && last) {
      showBalance(
        preview.current,
        hasPair ? plan : (localSketch ?? illustration),
        undefined,
        [],
        'preview',
      )
      const legend = preview.current.querySelector('.force-legend')
      if (
        legend?.firstChild &&
        preview.current.querySelectorAll('.measure button').length === 1
      )
        legend.firstChild.textContent = hasPair
          ? plan.clarify && !plan.outcome
            ? 'Your focus'
            : 'Suggested KPI'
          : 'Example KPI'
      if (
        legend?.lastChild &&
        preview.current.querySelectorAll('.counter button').length === 1
      )
        legend.lastChild.textContent = 'Countermeasure'
      for (const kind of ['measure', 'counter']) {
        const selector = '.force-column.' + kind + ' button'
        preview.current
          .querySelectorAll<HTMLButtonElement>(selector)
          .forEach((button, index) => {
            button.setAttribute('aria-label', 'Preview ' + button.textContent)
            button.addEventListener('click', () => {
              if (view === 'Overview')
                balance.current
                  ?.querySelectorAll<HTMLButtonElement>(selector)
                  [index]?.click()
            })
          })
      }
    }
    if (!balance.current) return
    if (last && hasPair) {
      showBalance(
        balance.current,
        plan,
        ai ? (text) => discussPattern.current(text) : undefined,
        turns,
        view === 'Overview',
      )
      const list = balance.current.nextElementSibling
      if (
        list instanceof HTMLDetailsElement &&
        list.classList.contains('planner-takeaways')
      ) {
        linkTrapCards(
          balance.current,
          list,
          list.querySelectorAll<HTMLDetailsElement>('.planner-cards > details'),
        )
      }
    } else {
      showBalance(
        balance.current,
        localSketch ?? {
          measure: illustration.measure,
          why: illustration.why,
          counter: illustration.counter,
          cost: illustration.cost,
          takeaways: [
            {
              kind: 'trap',
              name: illustration.trap,
              why: illustration.risk,
              check: illustration.check,
              question: illustration.question,
            },
          ],
        },
        undefined,
        [],
        true,
      )
    }
  }, [
    turns,
    last,
    ai,
    view,
    illustration,
    hasPair,
    plan,
    reviewing,
    localSketch,
  ])
  useEffect(() => {
    const scroll = () => {
      if (dialogue.current)
        dialogue.current.scrollTop = dialogue.current.scrollHeight
    }
    scroll()
    window.addEventListener('resize', scroll)
    return () => window.removeEventListener('resize', scroll)
  }, [last, prompt, reviewing])

  async function submit(starter?: (typeof starters)[number], session = login) {
    if (busy || !ready) return
    const answer = starter?.prompt ?? draft.trim()
    if (starter) {
      setExample(starter)
      setDraft(answer)
    }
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
      if (ai && !session) {
        const available = await signupAvailable(
          window.location.origin,
          controller.signal,
        ).catch(() => false)
        if (controller.signal.aborted) return
        if (available) {
          setLoginRequest(true)
        } else
          setError(
            last?.ai
              ? 'AI sign-in is unavailable on this site. Your plan is saved in this browser. Try again later.'
              : 'AI sign-in is unavailable on this site. Choose Settings → Disable all AI to continue without signing in.',
          )
        return
      }
      let turn: Turn
      if (ai && session) {
        await checkCredit((signal) => usageToken(session, signal), controller.signal)
        if (controller.signal.aborted) return
        turn = await ask(
          session,
          plannerContext(turns, prompt, answer),
          controller.signal,
        )
      } else if (field)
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
      setArrived(true)
      setDraft(edit?.draft ?? '')
      if (completePlan(turn)) showPlan()
      else returnToChat()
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
  const metricButtons = (items: typeof starters) => (
    <div
      className={
        items === commonMetrics
          ? 'planner-metrics'
          : 'mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-2'
      }
    >
      {items.map((item) => (
        <button
          className="planner-example"
          key={item.id}
          disabled={!ready || busy}
          onClick={() => {
            if (draft.trim() && !starters.some((s) => s.prompt === draft)) {
              setError(
                'Your draft is still here. Clear it first to try a different example.',
              )
              input.current?.focus()
              return
            }
            if (ai) {
              setExample(item)
              setDraft(item.prompt)
              setError('')
              input.current?.focus()
            } else void submit(item)
          }}
        >
          {items === commonMetrics ? (
            item.prompt
          ) : (
            <>
              <span>
                <span className="planner-eyebrow">{item.domain}</span>
                {item.prompt}
              </span>
              <ArrowRight size={16} className="shrink-0" aria-hidden />
            </>
          )}
        </button>
      ))}
    </div>
  )
  const trapCount =
    plan.takeaways?.filter((item) => item.kind === 'trap').length ?? 0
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
    <main className="fo-planner mx-auto w-full max-w-7xl px-3 py-4 sm:px-6">
      <header className="planner-heading" ref={heading}>
        <h1 className="mr-auto text-xl font-bold">Dashboard Planner</h1>
        {signup && (
          <details className="relative text-sm">
            <summary className="cursor-pointer">Settings</summary>
            <label className="absolute right-0 z-10 flex w-max items-center gap-2 rounded border bg-white p-3 text-gray-900 shadow">
              <input
                type="checkbox"
                checked={!ai}
                disabled={busy}
                onChange={(event) => {
                  const disabled = event.target.checked
                  setAi(!disabled)
                  setLoginRequest(false)
                  setError('')
                  try {
                    localStorage.setItem('planner.disableAI', String(disabled))
                  } catch {
                    setStorageWarning('AI preference applies until this page closes.')
                  }
                }}
              />
              Disable all AI
            </label>
          </details>
        )}
        {login && <PlannerUsage login={login} />}
        {last && (
          <>
            <button disabled={busy || !ready} onClick={() => switchPlan()}>
              Save and start new
            </button>
            <button
              disabled={busy}
              aria-expanded={reviewing}
              aria-controls="planner-review"
              onClick={reviewing ? returnToChat : showPlan}
            >
              {reviewing ? 'Back to chat' : 'View plan'}
            </button>
          </>
        )}
      </header>
      {storageWarning && <p role="alert">{storageWarning}</p>}
      <div className="planner-workspace" data-split={!reviewing}>
        <section
          hidden={reviewing}
          className="min-w-0"
          aria-label="Planning conversation"
        >
          {last && (
            <div
              ref={dialogue}
              className="planner-dialogue"
              role="region"
              aria-label="Conversation history"
              tabIndex={0}
            >
              {turns.map((turn, index) => {
                const latest = index === turns.length - 1
                return (
                  <div key={index}>
                    <p className="planner-user">
                      <strong>You</strong>
                      {turn.answer}
                    </p>
                    <div className="planner-coach">
                      <strong>
                        <MessageCircle size={15} aria-hidden />
                        {turn.ai ? 'Focused Objective coach' : 'Guided planner'}
                        {latest && arrived && (
                          <span>{finished ? 'Plan ready' : 'New reply'}</span>
                        )}
                      </strong>
                      {turn.textOnly && (
                        <small>Text reply · Plan unchanged</small>
                      )}
                      {turn.reply && <p>{turn.reply}</p>}
                      {latest ? (
                        <>
                          {plan.goal ? (
                            <p>Goal — {plan.goal}</p>
                          ) : (
                            !ai &&
                            field === 'goal' && (
                              <p>
                                Goal idea —{' '}
                                {plan.goalIdea ||
                                  'Measure a baseline first, then choose a target and date.'}
                              </p>
                            )
                          )}
                          {prompt && <label htmlFor="idea">{prompt}</label>}
                        </>
                      ) : (
                        <>
                          <p>{turns[index + 1].question}</p>
                          {turn.plan.measure && (
                            <details>
                              <summary>Measures at this point</summary>
                              <p>
                                {turn.plan.measure} — {turn.plan.why}
                              </p>
                              <p>
                                {turn.plan.counter} — {turn.plan.cost}
                              </p>
                            </details>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="sr-only" role="status">
            {arrived &&
              (finished
                ? 'Plan ready for review.'
                : ['New reply.', last?.reply, prompt].join(' '))}
          </div>
          {finished && (
            <div className="planner-row">
              <strong>Your plan is ready to review.</strong>
              <div className="flex flex-wrap gap-3">
                {revision('goal', 'Revise goal')}
                {revision('limit', 'Revise limit')}
                {revision('check', 'Revise next check')}
              </div>
            </div>
          )}
          {loginRequest && ai && !login && (
            <div className="planner-row">
              <strong>Login (for AI access)</strong>
              <p className="text-sm">
                <strong>Your first $1 of AI coaching is on us. (it goes a long way)</strong>{' '}
                Explore dashboard traps, discover missing countermeasures and
                refine your plans. When your credit runs out, AI pauses until
                you add more. No subscription or automatic charges.
              </p>
              <label className="my-3 flex items-center gap-2 text-sm">
                <input
                  ref={remember}
                  type="checkbox"
                  autoComplete="off"
                  disabled={busy}
                  className="size-4 accent-teal-800"
                />
                Remember me for 7 days
              </label>
              <button
                disabled={busy}
                onClick={() => {
                  setLoginRequest(false)
                }}
              >
                Cancel sign-in
              </button>
              <iframe
                ref={frame}
                title="Login (for AI access)"
                className="mt-4 h-[26rem] w-full rounded-xl"
                src={signup}
                onLoad={() =>
                  frame.current?.contentWindow?.postMessage(
                    { type: 'usagetap.customerSignup.requestGateway' },
                    origin,
                  )
                }
              />
            </div>
          )}
          {!last && !loginRequest && (
            <div>
              <h2 className="mb-2 text-xl font-bold">
                <label htmlFor="idea">{prompt}</label>
              </h2>
              <p className="text-sm">
                {ai
                  ? 'Choose a metric to draft a message.'
                  : 'Choose a metric to start guided questions.'}
              </p>
              {metricButtons(commonMetrics)}
            </div>
          )}
          {prompt && !loginRequest ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <textarea
                ref={input}
                value={draft}
                id="idea"
                rows={2}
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
                onChange={(e) => {
                  setArrived(false)
                  setDraft(e.target.value)
                }}
                placeholder={
                  !last
                    ? 'Or type your own metric…'
                    : !ai && field === 'support'
                      ? 'It’s fine to say “not sure”'
                      : 'Write a reply…'
                }
              />
              <details>
                <summary className="text-xs">
                  {ai
                    ? 'Preview AI request & shortcuts'
                    : 'Privacy & shortcuts'}
                </summary>
                <p id="planner-keys" className="mt-2 mb-3 text-sm">
                  Enter to {ai ? (login ? 'send' : 'sign in') : 'continue'} ·
                  Ctrl+Enter or Shift+Enter for a new line
                </p>
                <p>
                  Plans are saved only in this browser. Download a copy before
                  clearing browser data.
                </p>
                {ai ? (
                  <>
                    <p>
                      UsageTap receives your message,
                      current question, working plan and up to four recent AI
                      exchanges. Leave out personal or confidential records.
                    </p>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap text-xs">
                      {context}
                    </pre>
                    <PlannerErrors />
                  </>
                ) : (
                  <p>
                    Guided answers stay in this browser. No AI credit needed.
                  </p>
                )}
              </details>
              <div className="flex items-center gap-2">
                <button
                  className="planner-primary grow justify-center"
                  aria-busy={busy}
                  disabled={
                    !ready || busy || (!(ai && !login) && !draft.trim())
                  }
                >
                  {busy && (
                    <LoaderCircle
                      className="motion-safe:animate-spin"
                      size={19}
                      aria-hidden
                    />
                  )}
                  {busy
                    ? ai && login
                      ? 'Thinking…'
                      : 'Working…'
                    : ai
                      ? login
                        ? 'Send to AI'
                        : 'Sign up or sign in for AI'
                      : 'Continue'}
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
            </form>
          ) : null}
          {error && (
            <p role="alert" className="mt-3 font-bold">
              {error}
            </p>
          )}
          {!loginRequest && (
            <>
              {!last && (
                <details
                  className="mt-3"
                  open={
                    domainMetrics.includes(example) && draft === example.prompt
                  }
                >
                  <summary>More examples by industry</summary>
                  {metricButtons(domainMetrics)}
                </details>
              )}
            </>
          )}
        </section>
        {last && !reviewing && (
          <aside inert={busy} className="planner-preview min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {hasPair ? 'Plan preview' : 'Example · ' + exampleTitle}
              </strong>
              <button onClick={jumpToDiagram}>Full diagram ↓</button>
            </div>
            <div ref={preview} />
            {hasPair && (
              <div className="flex justify-between gap-2">
                {revision('measure', 'Change KPI')}
                {revision('counter', 'Change check')}
              </div>
            )}
          </aside>
        )}
        <section
          id="planner-review"
          className={last ? 'min-w-0 col-span-full' : 'min-w-0'}
          inert={busy}
          ref={review}
          tabIndex={-1}
          aria-label="Working plan"
        >
          {(reviewing || !last) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className={last ? 'text-xl font-bold' : 'text-sm font-bold'}>
                {finished
                  ? '✓ Your plan is ready to review'
                  : last
                    ? 'Your working plan'
                    : 'Example · ' + exampleTitle}
              </h2>
              {last && (
                <details>
                  <summary>Export plan</summary>
                  <div className="flex flex-wrap gap-3">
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
                    <button
                      onClick={() => download('dashboard-plan', exportText)}
                    >
                      <Download size={16} /> Download Markdown
                    </button>
                  </div>
                </details>
              )}
            </div>
          )}
          {!last ? (
            <>
              <div ref={balance} />
              <details className="planner-row">
                <summary>Example data brief</summary>
                <p>{illustration.inputs}</p>
              </details>
            </>
          ) : (
            <>
              {reviewing && (
                <>
                  <p className="text-sm">{plan.decision || plan.topic}</p>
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
                </>
              )}
              {view === 'Overview' && (
                <>
                  {!hasPair && (
                    <p className="mt-3">
                      <strong>Example · {exampleTitle}</strong> · Illustrative
                      only
                    </p>
                  )}
                  <div ref={balance} />
                  {!!plan.takeaways?.length && (
                    <details className="planner-takeaways" open>
                      <summary>
                        Coaching takeaways ({plan.takeaways.length})
                        {trapCount > 0 &&
                          ' · ' +
                            trapCount +
                            (trapCount === 1 ? ' trap' : ' traps')}
                      </summary>
                      <div className="planner-cards">
                        {(['trap', 'measure', 'counter'] as const)
                          .flatMap((kind) =>
                            plan.takeaways!.filter(
                              (item) => item.kind === kind,
                            ),
                          )
                          .map((item, index) => (
                            <Insight
                              key={item.kind + item.name}
                              firstCheck={item.kind === 'trap' && index === 0}
                              item={item}
                              discuss={
                                ai && item.kind === 'trap' ? suggest : undefined
                              }
                            />
                          ))}
                      </div>
                    </details>
                  )}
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
                          <Insight
                            key={item.kind + item.name}
                            item={item}
                            expanded
                            discuss={
                              ai && item.kind === 'trap' ? suggest : undefined
                            }
                          />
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
          {last &&
            (reviewing ? (
              <div className="planner-row flex flex-wrap justify-between gap-2">
                <button onClick={returnToChat}>Return to conversation</button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Clear this plan and its conversation from this browser?',
                      )
                    ) {
                      switchPlan(undefined, true)
                    }
                  }}
                >
                  Delete current plan
                </button>
              </div>
            ) : (
              <button onClick={returnToChat}>↑ Back to conversation</button>
            ))}
        </section>
      </div>
      {!reviewing && (
        <div className="planner-row planner-secondary">
          {last && (
            <div className="flex flex-wrap gap-3">
              {requested && turns[0].answer !== example.prompt && (
                <p>
                  Your saved plan is open. To try the {example.domain} example,
                  choose Save and start new.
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
            </div>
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
      )}
      <div className="planner-saved">
        {savedPlans.length > 0 && (
          <details className="min-w-0 grow">
            <summary>Saved plans ({savedPlans.length})</summary>
            <p>Opening a plan saves your current conversation first.</p>
            {savedPlans.map((item, i) => (
              <button
                className="planner-example"
                key={i}
                disabled={busy}
                onClick={() => switchPlan(item)}
              >
                <span>
                  {item.turns[0].answer.slice(0, 100)}
                  <small className="block">
                    {new Date(item.savedAt).toLocaleString()} ·{' '}
                    {item.turns.length}{' '}
                    {item.turns.length === 1 ? 'message' : 'messages'}
                  </small>
                </span>
                <ArrowRight size={16} className="shrink-0" aria-hidden />
              </button>
            ))}
          </details>
        )}
      </div>
      <footer className="planner-row flex flex-wrap justify-between gap-2">
        <Link
          to="/articles/$slug"
          params={{ slug: 'every-improvement-deserves-a-question-about-cost' }}
          target="_blank"
          rel="noopener noreferrer"
        >
          Read the article · Every improvement deserves a question about cost ↗
        </Link>
        <Link to="/book">Book a consultation →</Link>
      </footer>
    </main>
  )
}
