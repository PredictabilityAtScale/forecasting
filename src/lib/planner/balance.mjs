// Kept identical in Golden Insights and Dashboard Planner. No measured data is used.
import { imageButton } from './balance-image.mjs'

export function discussionDraft({ kind, name, question }) {
  if (kind !== 'trap') return (name + ' — ' + question).slice(0, 800)
  const followUp = ' How can I test this?'
  return (question || name).slice(0, 800 - followUp.length) + followUp
}

const patterns = [
  [
    'Together',
    'Could the change in one be coming at the expense of the other? Compare the same groups over the same period.',
  ],
  [
    'Opposite',
    'Would the pattern hold within each group? Check whether the mix of cases changed.',
  ],
  [
    'One flat',
    'Could the second measure respond later? Allow enough follow-up time before drawing a conclusion.',
  ],
]
const trends = {
  up: [
    'Rising',
    'M6 46 L30 35 L51 39 L77 21 L98 26 L127 7 M113 6 L127 7 L123 21',
  ],
  down: [
    'Falling',
    'M6 7 L30 18 L51 14 L77 32 L98 27 L127 46 M113 47 L127 46 L123 32',
  ],
  flat: [
    'Steady',
    'M6 26 L30 23 L51 29 L77 25 L98 27 L127 26 M116 16 L127 26 L116 36',
  ],
}
function node(tag, text, cls) {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  if (text) item.textContent = text
  return item
}
function graphic(viewBox, path) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', viewBox)
  svg.setAttribute('aria-hidden', 'true')
  const line = document.createElementNS(ns, 'path')
  line.setAttribute('d', path)
  svg.append(line)
  return svg
}
function metric(title, primary) {
  const side = node('div', '', 'balance-side')
  const label = node('span', title, 'balance-label')
  const name = node('strong', primary)
  const chart = graphic('0 0 134 54', '')
  const direction = node('span', '', 'balance-direction')
  side.append(label, name, chart, direction)
  return {
    side,
    name,
    draw(key) {
      const [text, path] = trends[key]
      direction.textContent = text
      chart.firstChild.setAttribute('d', path)
      return text.toLowerCase()
    },
  }
}

export function showBalance(root, plan, discuss, turns = [], sketch = false) {
  root.replaceChildren()
  if (!plan.measure || !plan.counter) return
  const names = (p, kind) =>
    [
      p[kind],
      ...(p.takeaways || []).filter((t) => t.kind === kind).map((t) => t.name),
    ].filter(Boolean)
  const signature = (name) => name.toLowerCase().trim().replace(/\s+/g, ' ')
  const labels = turns[0]?.labels
  const source = (name) =>
    labels
      ? labels.some((item) => signature(item.name) === signature(name))
        ? 'On dashboard'
        : 'Suggested'
      : ''
  const dimensions = {}
  for (const kind of ['measure', 'counter']) {
    const seen = new Set()
    dimensions[kind] = names(plan, kind).filter((name) => {
      const id = signature(name)
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  }
  if (sketch) {
    root.append(
      forceSketch(plan, dimensions, discuss, sketch === 'preview', source),
    )
    return
  }
  const panel = node('div', '', 'metric-balance')
  const heading = node('div', '', 'balance-heading')
  heading.append(
    node('strong', 'What if they move…'),
    node('small', 'Hypothetical trends'),
  )
  const controls = node('div', '', 'balance-controls')
  const pair = node('div', '', 'balance-pair')
  const left = metric('Measure', plan.measure)
  const right = metric('Countermeasure', plan.counter)
  const pivot = graphic(
    '0 0 48 48',
    'M24 6 V39 M13 40 H35 M6 14 H42 M11 14 L3 29 Q11 36 19 29 L11 14 M37 14 L29 29 Q37 36 45 29 L37 14 M3 29 H19 M29 29 H45',
  )
  pair.append(left.side, pivot, right.side)
  const note = node('p')
  note.setAttribute('aria-live', 'polite')
  const actions = node('div', '', 'balance-actions')
  const reverse = node('button', '⇅ Reverse direction')
  reverse.type = 'button'
  actions.append(reverse)
  const ask = node('button', 'Discuss this pattern →')
  ask.type = 'button'
  if (discuss) actions.append(ask)
  let index = 0
  let reversed = false
  const buttons = patterns.map(([title], i) => {
    const button = node('button', title)
    button.type = 'button'
    button.onclick = () => {
      index = i
      update()
    }
    controls.append(button)
    return button
  })
  reverse.onclick = () => {
    reversed = !reversed
    update()
  }
  function update() {
    buttons.forEach((button, i) =>
      button.setAttribute('aria-pressed', String(i === index)),
    )
    const first = left.draw(reversed ? 'down' : 'up')
    const second = right.draw(
      index === 2 ? 'flat' : (index === 0) !== reversed ? 'up' : 'down',
    )
    note.textContent = patterns[index][1]
    ask.onclick = () =>
      discuss(
        'Suppose “' +
          left.name.textContent +
          '” is ' +
          first +
          ' and “' +
          right.name.textContent +
          '” is ' +
          second +
          '. What could explain that pattern, and how could we test it?',
      )
  }
  panel.append(heading, controls, pair, note, actions)
  const options = node('div', '', 'balance-options')
  const history = node('details', '', 'balance-history')
  const earlier = node('div', '', 'balance-options')
  let previousCount = 0
  for (const [kind, title, axis] of [
    ['measure', 'Measures', left],
    ['counter', 'Countermeasures', right],
  ]) {
    const current = dimensions[kind]
    const seen = new Set(current.map(signature))
    for (const { from } of plan.superseded || []) seen.add(signature(from))
    const unique = (name) => {
      const id = signature(name)
      if (seen.has(id)) return false
      seen.add(id)
      return true
    }
    const older = turns
      .slice(0, -1)
      .reverse()
      .flatMap((t) => names(t.plan, kind))
      .filter(unique)
    previousCount += older.length
    const group = node('div', '', 'balance-' + kind)
    const past = node('div', '', 'balance-' + kind)
    const picks = []
    function pick(name) {
      axis.name.textContent = name
      if (labels)
        axis.side.querySelector('.balance-label').textContent =
          (kind === 'measure' ? 'Measure' : 'Countermeasure') +
          ' · ' +
          source(name)
      for (const button of picks)
        button.setAttribute('aria-pressed', String(button.textContent === name))
      update()
    }
    for (const [list, container] of [
      [current, group],
      [older, past],
    ]) {
      if (list.length)
        container.append(node('strong', title + ' (' + list.length + ')'))
      for (const name of list) {
        const button = node('button', name)
        button.type = 'button'
        if (labels) button.dataset.source = source(name)
        button.onclick = () => pick(name)
        picks.push(button)
        container.append(button)
      }
    }
    pick(current[0])
    options.append(group)
    earlier.append(past)
  }

  if (options.querySelectorAll('button').length > 2 || previousCount) {
    panel.append(
      node('small', 'Choose one from each column to compare.', 'balance-help'),
      options,
    )
  }
  if (previousCount) {
    history.append(
      node('summary', 'Earlier ideas (' + previousCount + ')'),
      node(
        'small',
        'These appeared in earlier drafts and may have been replaced or rejected.',
      ),
      earlier,
    )
    panel.append(history)
  }
  root.append(panel)
  update()
}
// The labels and spokes are the plan's actual choices. Length encodes no score.
function forceSketch(plan, dimensions, discuss, preview, source) {
  const paper = node('div', '', 'force-paper')
  const heading = node('div', '', 'force-heading')
  heading.append(node('span', 'Balance'), ' competing forces')
  const caption = node(
    'div',
    'It’s a many-way tug-of-war. Pull harder on any one rope and the whole balance shifts.',
    'force-caption',
  )
  const diagram = node('div', '', 'force-diagram')
  const ropes = graphic('0 0 100 100', '')
  ropes.setAttribute('preserveAspectRatio', 'none')
  ropes.replaceChildren()
  // Both bands apply in every direction. The spokes show choices, not scores.
  const hub = document.createElementNS(ropes.namespaceURI, 'svg')
  hub.setAttribute('viewBox', '0 0 100 100')
  hub.setAttribute('aria-hidden', 'true')
  hub.classList.add('force-hub')
  for (const [zone, radius] of [
    ['expected', 19],
    ['beyond', 38],
  ]) {
    const ring = document.createElementNS(hub.namespaceURI, 'circle')
    ring.setAttribute('cx', '50')
    ring.setAttribute('cy', '50')
    ring.setAttribute('r', String(radius))
    ring.classList.add(zone)
    hub.append(ring)
  }
  diagram.append(ropes, hub)
  const key = node('div', '', 'force-key')
  key.append(
    node('span', 'Inner · Trade-off', 'expected'),
    node('span', 'Outer · Risk', 'beyond'),
  )
  const question = node('div', '', 'force-question')
  question.setAttribute('aria-live', 'polite')
  const ask = node('button', 'Discuss this question →', 'force-ask')
  ask.type = 'button'
  const all = []
  function select(item) {
    for (const entry of all) {
      const on = entry === item
      entry.button.setAttribute('aria-pressed', String(on))
      entry.rope.setAttribute('stroke', on ? '#254dab' : '#29323d')
      entry.rope.setAttribute('stroke-width', on ? '3' : '1.6')
    }
    const { name, kind } = item
    const takeaway = plan.takeaways?.find(
      (t) => t.kind === kind && t.name === name,
    )
    const prompt =
      takeaway?.question ||
      (kind === 'measure'
        ? 'If we pull harder here, what might give elsewhere?'
        : 'What would we notice first if this started to slip?')
    question.replaceChildren(
      node('small', [name, source(name)].filter(Boolean).join(' · ')),
      node('strong', prompt),
    )
    const check = takeaway
      ? [takeaway.why, takeaway.check].filter(Boolean).join(' ')
      : kind === 'measure'
        ? plan.why
        : plan.cost
    if (check) question.append(node('div', check))
    ask.onclick = () =>
      discuss(
        'Thinking about “' +
          name +
          '”, ' +
          prompt +
          ' What early warning could we test?',
      )
  }
  for (const [kind, names] of Object.entries(dimensions)) {
    const items = preview ? names.slice(0, 3) : names
    const left = kind === 'measure'
    const column = node('div', '', 'force-column ' + kind)
    const side = left ? 1 : -1
    items.forEach((name, i) => {
      const y = (100 * (i + 0.5)) / items.length
      const x = left ? 0 : 100
      const rope = graphic(
        '0 0 100 100',
        'M50 50 Q' +
          (50 - side * 24) +
          ' ' +
          ((50 + y) / 2 + 1) +
          ' ' +
          x +
          ' ' +
          y,
      ).firstChild
      rope.setAttribute('vector-effect', 'non-scaling-stroke')
      ropes.append(rope)
      const button = node('button')
      button.append(node('span', name))
      const origin = source(name)
      button.title = [name, origin].filter(Boolean).join(' · ')
      if (origin) button.setAttribute('aria-description', origin)
      if (origin === 'Suggested') {
        button.dataset.suggested = 'true'
        rope.setAttribute('stroke-dasharray', '6 6')
      }
      button.type = 'button'
      const figure = graphic(
        '0 0 36 48',
        'M7 9 C1 8 2 1 8 2 C15 1 14 10 7 9 M8 10 L14 27 L4 40 M14 27 L22 31 L19 43 M7 14 L15 18 L28 21 M10 15 L17 23 L28 23 L35 24 M2 40 L7 40 M17 43 L22 43',
      )
      button.append(figure)
      const item = { name, kind, button, rope }
      all.push(item)
      button.onclick = () => select(item)
      column.append(button)
    })
    diagram.append(column)
  }
  const legend = node('div', '', 'force-legend')
  for (const [kind, label] of [
    ['measure', 'Measures'],
    ['counter', 'Countermeasures'],
  ]) {
    const count = dimensions[kind].length
    legend.append(node('span', label + (count > 1 ? ' (' + count + ')' : '')))
  }
  if (!preview) {
    const header = node('div', '', 'force-header')
    header.append(heading, key, imageButton(paper))
    paper.append(
      header,
      caption,
      node(
        'div',
        'The rings illustrate possible trade-offs. They don’t show measured thresholds.',
        'force-rings',
      ),
    )
  }
  if (source(plan.measure)) {
    const lines = node('div', '', 'force-lines')
    lines.append(
      node('span', 'On dashboard'),
      node('span', 'Suggested', 'suggested'),
      node('span', 'Selected', 'selected'),
    )
    paper.append(lines)
  }
  paper.append(legend, diagram)
  if (preview && Object.values(dimensions).some((items) => items.length > 3))
    paper.append(
      node('small', 'Open the full diagram to see all signals.', 'force-more'),
    )
  if (!preview && plan.limit)
    paper.append(node('strong', 'Reconsider if — ' + plan.limit, 'force-limit'))
  paper.append(question)
  if (discuss) paper.append(ask)
  select(all[0])
  const traps =
    plan.takeaways?.filter((t) => t.kind === 'trap' && t.question) || []
  if (!preview && traps.length) {
    const checks = node('div', '', 'force-checks')
    checks.append(node('strong', 'What could fool us?'))
    for (const t of traps) {
      const row = node('details')
      row.append(node('summary', t.question), node('div', t.check))
      checks.append(row)
    }
    paper.append(checks)
  }
  return paper
}

// Link diagram questions to their matching cards in the same order.
export function linkTrapCards(root, list, cards) {
  const reveal = (card) => {
    list.open = card.open = true
    const title = card.querySelector('summary')
    title.focus({ preventScroll: true })
    title.scrollIntoView({ block: 'center' })
  }
  root.querySelectorAll('.force-checks details').forEach((row, index) => {
    if (!cards[index]) return
    const link = node('button', 'View trap')
    link.type = 'button'
    link.onclick = () => reveal(cards[index])
    row.append(link)
  })
  return reveal
}
