export const titleKey = (title) =>
  title.trim().replace(/\s+/g, ' ').toLowerCase()

function definitions(plan) {
  const entries = [...(plan.takeaways || [])]
  for (const kind of ['measure', 'counter']) {
    if (plan[kind]) entries.push({ kind, name: plan[kind] })
  }
  return new Map(entries.map((item) => [titleKey(item.name), item]))
}

// Only link actual titles of the same kind. A stale suggestion must never
// remove a current primary, or an unrelated item with a similar name.
export function replacements(previous, plan, edits) {
  const before = definitions(previous)
  const after = definitions(plan)
  const links = new Map()
  for (const edit of edits) {
    const old = before.get(titleKey(edit.from))
    const current = after.get(titleKey(edit.to))
    if (!old || old.kind !== current?.kind) continue
    const key = titleKey(old.name)
    if (
      [plan.measure, plan.counter].some(
        (name) => name && titleKey(name) === key,
      )
    )
      continue
    if (key !== titleKey(current.name))
      links.set(key, { from: old.name, to: current.name })
  }
  return [...links.values()].filter(({ to }) => !links.has(titleKey(to)))
}

// Older plans have no explicit links. Only infer an unambiguous added
// deadline on an otherwise identical signal, never a fuzzy title match.
const deadline =
  / within (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|fourteen|thirty) (?:business |calendar )?(?:minutes?|hours?|days?|weeks?|months?|years?)$/

function inferDeadlines(plan, active, links) {
  const timed = new Map()
  for (const [key, item] of active) {
    if (item.kind === 'trap' || !deadline.test(key)) continue
    const base = key.replace(deadline, '')
    if (active.get(base)?.kind !== item.kind) continue
    timed.set(base, timed.has(base) ? null : item.name)
  }
  for (const [key, to] of timed) {
    const { name, kind } = active.get(key)
    if (!to || !plan[kind] || titleKey(plan[kind]) === key) continue
    links.set(key, { from: name, to })
  }
}

export function currentDefinitions(plan, turns) {
  const active = definitions(plan)
  const links = new Map()
  for (const turn of turns) {
    inferDeadlines(turn.plan, definitions(turn.plan), links)
    for (const { from, to } of turn.replacements || [])
      links.set(titleKey(from), { from, to })
  }
  // An old primary recovered from the conversation may already have
  // been refined. Respect an explicit return to it in the latest draft.
  const latest = definitions(turns.at(-1).plan)
  for (const key of links.keys()) {
    if (!latest.has(key)) active.delete(key)
  }
  const inferred = new Map()
  inferDeadlines(plan, active, inferred)
  for (const [key, link] of inferred) {
    links.set(key, link)
    active.delete(key)
  }

  // Follow revisions all the way to today's definition. Reinstated titles
  // and rejected lines of inquiry do not belong in the superseded list.
  const superseded = []
  for (const [key, { from, to }] of links) {
    if (active.has(key)) continue
    const seen = new Set([key])
    let target = titleKey(to)
    while (!active.has(target) && links.has(target) && !seen.has(target)) {
      seen.add(target)
      target = titleKey(links.get(target).to)
    }
    if (active.has(target))
      superseded.push({ from, to: active.get(target).name })
  }
  const result = { ...plan }
  if (plan.takeaways)
    result.takeaways = plan.takeaways.filter((item) =>
      active.has(titleKey(item.name)),
    )
  if (superseded.length) result.superseded = superseded
  else delete result.superseded
  return result
}

export function historyEntries(plan) {
  const groups = new Map()
  for (const { from, to } of plan.superseded || []) {
    if (!groups.has(to)) groups.set(to, [])
    groups.get(to).push(from)
  }
  return [...groups].map(([current, earlier]) => [
    'Current definition · ' + current,
    'Superseded ' +
      (earlier.length === 1 ? 'definition' : 'definitions') +
      ' — ' +
      earlier.join(' • '),
  ])
}
