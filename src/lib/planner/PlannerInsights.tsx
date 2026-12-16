import { useState } from 'react'
import { discussionDraft } from './balance.mjs'
import { chartPrompt, onDashboard, parseTitles, trapKey } from './insights.mjs'
import type { DashboardLabel, Takeaway } from './engine.mjs'

export function TitleStart({
  start,
  disabled,
}: {
  start: (labels: DashboardLabel[]) => void
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [titles, setTitles] = useState('')
  const labels = parseTitles(titles)
  return (
    <details
      className="planner-titles mt-3"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>Start from dashboard titles</summary>
      {open && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (labels.length && !disabled) start(labels)
          }}
        >
          <label htmlFor="planner-titles">Chart and KPI titles</label>
          <p className="text-sm" id="planner-title-help">
            Paste one title per line. Start a line with “KPI:” to mark a key
            measure. Leave out values and private data. This first check runs in
            your browser without AI.
          </p>
          <textarea
            id="planner-titles"
            aria-describedby="planner-title-help"
            rows={4}
            value={titles}
            disabled={disabled}
            placeholder={
              'KPI: Sales by region\nQuarterly sales trend\nProfit by product'
            }
            onChange={(event) => setTitles(event.target.value)}
          />
          <button
            className="planner-primary"
            disabled={disabled || !labels.length}
          >
            Show measures and traps
          </button>
        </form>
      )}
    </details>
  )
}

export function DashboardTitles({
  labels,
  focus,
  change,
  disabled,
}: {
  labels: DashboardLabel[]
  focus: string
  change?: (label: DashboardLabel) => void
  disabled: boolean
}) {
  return (
    <div className="planner-titles mb-3">
      {change && labels.length > 1 && (
        <label>
          Focus on
          <select
            value={focus}
            disabled={disabled}
            onChange={(event) => change(labels[event.target.selectedIndex])}
          >
            {labels.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      <details>
        <summary>
          {labels.length} dashboard{' '}
          {labels.length === 1 ? 'measure' : 'measures'} · View titles
        </summary>
        <ul>
          {labels.map(({ name, sources }) => (
            <li key={name}>
              {sources.join(' + ')} · {name}
            </li>
          ))}
        </ul>
        <p className="text-sm">Checks are suggestions based on titles alone.</p>
      </details>
    </div>
  )
}

export function Insight({
  item,
  expanded = false,
  firstCheck = false,
  discuss,
  focus,
  labels,
  dismiss,
}: {
  item: Takeaway
  expanded?: boolean
  firstCheck?: boolean
  discuss?: (text: string) => void
  focus: string
  labels?: DashboardLabel[]
  dismiss: (item: Takeaway) => void
}) {
  const [feedback, setFeedback] = useState('')
  const kind = { measure: 'Measure', counter: 'Countermeasure', trap: 'Trap' }[
    item.kind
  ]
  const suggested =
    labels && item.kind !== 'trap' && !onDashboard(item.name, labels)
  async function copy() {
    const prompt = chartPrompt(focus, item, labels)
    try {
      await navigator.clipboard.writeText(prompt)
      setFeedback('Copied')
    } catch {
      setFeedback(prompt)
    }
  }
  return (
    <details className={firstCheck ? 'mt-3 first-check' : 'mt-3'} open>
      <summary>
        {!expanded && kind + ' · '}
        {item.name}
        {suggested && <small> · Suggested</small>}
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
      <div className="flex flex-wrap gap-x-4">
        {discuss && (
          <button
            aria-label={'Discuss in chat — ' + item.name}
            type="button"
            onClick={() => discuss(discussionDraft(item))}
          >
            Discuss in chat
          </button>
        )}
        {focus && (
          <button
            type="button"
            aria-label={'Copy prompt — ' + item.name}
            title="Copy a chart request for your dashboard tool"
            onClick={copy}
          >
            Copy prompt
          </button>
        )}
        {item.kind === 'trap' && (
          <button
            type="button"
            aria-label={'Dismiss — ' + item.name}
            onClick={() => dismiss(item)}
          >
            Dismiss
          </button>
        )}
      </div>
      <div role="status" className="text-sm">
        {feedback === 'Copied'
          ? 'Prompt copied.'
          : feedback && (
              <label>
                Select and copy this chart prompt
                <textarea
                  readOnly
                  rows={5}
                  value={feedback}
                  onFocus={(e) => e.target.select()}
                />
              </label>
            )}
      </div>
    </details>
  )
}

export function ArchivedTraps({
  items,
  restore,
}: {
  items: Takeaway[]
  restore: (item: Takeaway) => void
}) {
  if (!items.length) return null
  return (
    <details className="planner-row planner-archive">
      <summary>Archived traps ({items.length})</summary>
      <p className="text-sm">
        Dismissed traps stay in the conversation and AI context. Restore one to
        include it in the diagram, cards and exports.
      </p>
      {items.map((item) => (
        <div
          className="flex items-center justify-between gap-2"
          key={trapKey(item)}
        >
          <span>{item.name}</span>
          <button
            aria-label={'Restore — ' + item.name}
            onClick={() => restore(item)}
          >
            Restore
          </button>
        </div>
      ))}
    </details>
  )
}
