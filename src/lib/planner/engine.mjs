import {
  currentDefinitions,
  historyEntries,
  replacements,
  titleKey,
} from './definitions.mjs'
import plannerRequest from './planner-request.json' with { type: 'json' }

import { starters } from './starters.ts'

const ideas = [
  [
    /\b(password|reset|support|help ?desk|tickets?)\b/i,
    'Median time to close a ticket',
    'Shows how long a typical resolved case took. Open cases are absent.',
    'Share reopened within seven days',
    'Closing too soon can send customers back for help. New tickets can hide that cost.',
  ],
  [
    /\b(prs?|pull requests?|code review|merges?)\b/i,
    'Median time from ready to merge',
    'Shows how quickly changes move through review once ready.',
    'Age of open, ready PRs',
    'Easy merges can hide a growing wait for harder changes. Inspect the oldest requests.',
  ],
  [
    /\b(jira|issues?|backlog|cycle time)\b/i,
    'Median time from start to completion',
    'Tracks how quickly work finishes once the team starts it.',
    'Age of unstarted requests',
    'Delaying the start can make delivery look faster while requesters wait longer.',
  ],
  [
    /\b(sales|deals?|discounts?|win rate)\b/i,
    'Wins per qualified opportunity',
    'Shows how often qualified demand turns into business.',
    'Contribution per qualified opportunity',
    'Discounts can win deals while reducing what remains after direct costs.',
  ],
  [
    /\b(retention|churn|returning users)\b/i,
    'Share of accounts repeating a useful task',
    'Choose a return window that matches when customers need the product.',
    'Opt-outs after reminders',
    'Repeated prompts can bring people back briefly while making them less willing to hear from you.',
  ],
  [
    /\b(activation|saas|onboarding|signups?)\b/i,
    'Share reaching a first useful result',
    'Shows whether new accounts get value beyond signup.',
    'Share returning for a meaningful task',
    'An easy first step may hide a product that customers never need again.',
  ],
  [
    /\b(time|wait|speed|fast\w*|duration|delay)\b/i,
    'Median elapsed time',
    'Shows how long a typical completed case took.',
    'Age of unfinished cases',
    'Finishing easy cases first can hide a growing queue of old work.',
  ],
]

function suggest(topic) {
  const deadline = topic.match(/\bwithin\s+(\d+|seven)\s+days?\b/i)
  if (
    deadline &&
    /\b(prs?|pull requests?)\b/i.test(topic) &&
    /merg/i.test(topic)
  ) {
    return {
      measure: 'Share of PRs merged ' + deadline[0],
      why: 'Start at first readiness for review. Allow the full window for every PR. Include late, unmerged and still-open PRs in the denominator.',
      counter: 'Age and reason at closure without merging',
      preparation:
        'One row per PR with repository, PR number, size at first readiness, ready date, merge date, closure date and reason. Keep open PRs. Check a sample of closures for duplicates and abandonment.',
      cost: 'A quick duplicate and a long wait can end the same way. Check older closures alongside the age of open PRs.',
      goalIdea:
        'Compare complete weeks by first ready date. Look for a higher on-time share without more late abandonments.',
    }
  }
  if (
    /\bmerged (?:prs?|pull requests?)\b/i.test(topic) &&
    !/\b(time|median|average|rate|share|percent|duration)\b|%/i.test(topic)
  ) {
    return {
      measure: 'Merged pull requests',
      why: 'Count merges over comparable periods. Smaller changes can raise the count without delivering more value.',
      counter: 'Share of merges reverted within seven days',
      cost: 'More merges could mean more changes to undo. Compare only merges with a full week of follow-up and check why each was reverted.',
      preparation:
        'One row per merged pull request with its merge date, any linked revert and the reason for it. Check a sample for partial reverts.',
      goalIdea:
        'Check whether more merges coincide with a higher share of reverts. Ask what improved for users.',
    }
  }
  const match = ideas.find(([pattern]) => pattern.test(topic))
  const [measure, why, counter, cost] = match
    ? match.slice(1)
    : [
        topic,
        'Start with your stated focus. Define the outcome and who counts before setting a target.',
        'Cases with an unintended cost',
        'Sample cases where the target was met. Check who was worse off and agree how to recognize that harm.',
      ]
  return {
    measure,
    why,
    counter,
    cost,
    ...(!match && { clarify: true }),
    goalIdea: match
      ? 'Compare “' +
        measure +
        '” with a complete baseline period. Set a target and date while keeping “' +
        counter +
        '” within an agreed limit.'
      : 'Define who counts and what success means, then measure a baseline before setting a target.',
  }
}

const questions = {
  topic: 'What do you want to measure?',
  outcome: 'What observable result would tell you this is going well?',
  decision: 'What decision would this measure help you make?',
  risk: 'If the number improves, who could still be worse off?',
  support:
    'What else would you measure, and why could it change your decision?',
  // Older saved guided conversations can still undo and edit these answers.
  data: 'What evidence do you already have?',
  collection: 'How could you check the missing evidence?',
  goal: 'What change would count as success, and by when?',
  limit: 'What cost would make you reconsider?',
  check: 'What will you check next, and when?',
  measure: 'What should the main measure be instead?',
  why: 'Why is this a better measure of success?',
  counter: 'What would you watch instead to spot the cost?',
  cost: 'Why would this reveal a cost that matters?',
}

export function nextField(plan) {
  return [
    'topic',
    ...(plan.clarify ? ['outcome'] : []),
    'decision',
    'risk',
    ...(!plan.data ? ['support'] : []),
    'goal',
    'limit',
    'check',
  ].find((key) => !plan[key])
}

export function question(plan, field = nextField(plan)) {
  if (!field) return ''
  if (field === 'goal')
    return (
      'What would success look like for “' + plan.measure + '” and by when?'
    )
  if (field === 'support')
    return (
      'Beyond “' +
      plan.counter +
      '”, what else could change your decision, and why?'
    )
  if (field === 'limit')
    return 'What change in “' + plan.counter + '” would make you reconsider?'
  return questions[field]
}

export function metricStarter(topic) {
  return starters.find((item) => titleKey(item.prompt) === titleKey(topic))
}

export function answerPlan(plan, field, answer) {
  const value = answer.trim()
  if (!value || !Object.hasOwn(questions, field))
    throw new Error('Enter an answer to continue.')
  const next = { ...plan, [field]: value }
  if (field === 'topic') {
    Object.assign(next, suggest(value))
    const example = metricStarter(value)
    if (example) {
      const {
        measure,
        why,
        counter,
        cost,
        inputs,
        trap,
        risk,
        check,
        question,
      } = example
      return {
        ...next,
        measure,
        why,
        counter,
        cost,
        preparation: inputs,
        clarify: false,
        goalIdea:
          'Compare “' +
          measure +
          '” with a complete baseline while monitoring “' +
          counter +
          '”.',
        takeaways: [
          { kind: 'trap', name: trap, why: risk, check, question },
          {
            kind: 'counter',
            name: 'Check the cases left out',
            why: 'Missing records can hide the cost of a change.',
            check:
              'Count unresolved and missing outcomes separately. Inspect a sample before interpreting the trend.',
            question: 'Whose experience is absent from the result?',
          },
        ],
      }
    }
    next.takeaways = [
      {
        kind: 'trap',
        name: 'A different mix of work',
        why: 'The overall result can improve even when every group gets worse.',
        check:
          'Compare before and after within similar groups. Show the count and share of each group in both periods.',
        question: 'Would the improvement hold with the earlier mix?',
      },
      {
        kind: 'trap',
        name: 'Missing outcomes',
        why: 'Recent cases have had less time to finish or show harm.',
        check:
          'Compare groups with equal follow-up time. Count unresolved cases separately.',
        question:
          'Who disappears from the result if we only count completed cases?',
      },
    ]
  }
  if (field === 'outcome') {
    next.measure = value
    next.why =
      'This is the result you want to observe for “' +
      plan.topic +
      '”. Agree who counts and over what period.'
  }
  if (field === 'risk' && !plan.customCounter) {
    if (/new ticket|another ticket|repeat contact/i.test(value)) {
      next.counter = 'Same-problem contact within seven days'
      next.cost =
        'A new ticket can hide repeat work. Match customer and problem across channels, including reopened cases.'
    } else if (
      /abandon|unmerged|without merging/i.test(value) &&
      /merge/i.test(plan.measure)
    ) {
      next.counter = 'Age at closure without merging'
      next.cost =
        'A quick duplicate and a contribution abandoned after a month both count as closures. Compare how long people waited.'
    } else if (plan.counter === 'Cases with an unintended cost') {
      next.counter = 'Cases affected by the reported risk'
      next.cost =
        'Check a sample of successful cases for this concern: ' + value
    }
  }
  if (
    field === 'support' &&
    /^(no\b|none|unknown|unsure|not sure|i don.t know)/i.test(value)
  ) {
    next.preparation ||=
      'Start with a manual sample. Look for cases where the KPI improved but the intended outcome did not.'
  }
  if (field === 'data') {
    next.missing =
      /^(no\b|none|unknown)|missing|unsure|unreliable|don.t|cannot|can.t|not (sure|yet|available|tracked)/i.test(
        value,
      )
  }
  if (field === 'measure') {
    next.customMeasure = true
    delete next.clarify
    delete next.goalIdea
    next.why =
      'You proposed a replacement. Confirm why it fits before setting a new goal.'
    delete next.goal
    delete next.check
  }
  if (field === 'counter') {
    next.customCounter = true
    next.cost =
      'You proposed a different check. Confirm what harm it would reveal.'
    for (const key of [
      'data',
      'support',
      'preparation',
      'missing',
      'collection',
      'limit',
      'check',
      'goalIdea',
    ])
      delete next[key]
  }
  if (field === 'risk' && next.counter !== plan.counter) delete next.goalIdea
  return next
}

// Keep the prompt available for comparison with Golden Coaching.
export const plannerInstructions = plannerRequest.messages[0].content
const fields =
  plannerRequest.response_format.json_schema.schema.properties.plan.properties
const planKeys = Object.keys(fields).filter((key) =>
  fields[key].type.includes('string'),
)

// Older saved turns only kept the pair that was in focus. Recover distinct
// signals from this conversation without changing its snapshots or undo history.
export function workingPlan(turns) {
  const plan = turns.at(-1)?.plan ?? {}
  if (!plan.measure || !plan.counter) return plan
  const earlier = new Map()
  for (const turn of turns) {
    for (const name of turn.retired || []) earlier.delete(titleKey(name))
    for (const kind of ['measure', 'counter']) {
      const name = turn.plan[kind]
      if (!name) continue
      const why = kind === 'measure' ? turn.plan.why : turn.plan.cost
      earlier.set(titleKey(name), { kind, name, why })
    }
  }
  const primary = new Set([titleKey(plan.measure), titleKey(plan.counter)])
  const items = (plan.takeaways || []).filter(
    (item) => item.kind === 'trap' || !primary.has(titleKey(item.name)),
  )
  for (const name of primary) earlier.delete(name)
  for (const item of items) earlier.delete(titleKey(item.name))
  for (const { kind, name, why } of earlier.values()) {
    const harm = kind === 'counter'
    items.push({
      kind,
      name,
      why: why || 'An earlier suggestion from this conversation.',
      check: harm
        ? 'Compare this check with the main KPI for the same groups and time periods.'
        : 'Compare this measure with the main KPI and look for groups where the trends differ.',
      question: harm
        ? 'Would we still act if this got worse while the KPI improved?'
        : 'Would this measure point us toward a different decision?',
    })
  }
  return currentDefinitions(
    items.length || plan.takeaways ? { ...plan, takeaways: items } : plan,
    turns,
  )
}

export function plannerContext(turns, prompt, message) {
  const last = workingPlan(turns)
  const plan = Object.fromEntries(
    planKeys.filter((key) => last[key]).map((key) => [key, last[key]]),
  )
  if (last.support) plan.support = last.support
  if (last.takeaways?.length) plan.takeaways = last.takeaways
  if (last.dataBrief?.length) plan.dataBrief = last.dataBrief
  const recent = turns
    .filter((turn) => turn.ai)
    .slice(-4)
    .map(({ question, answer, reply }) => ({ question, answer, reply }))
  return JSON.stringify({ plan, recent, question: prompt, message }, null, 2)
}

const groups = {
  trap: 'Traps to look for',
  measure: 'Supporting measures',
  counter: 'Additional countermeasures',
}
const valid = (v) =>
  typeof v === 'string' &&
  v.trim() &&
  v.length <= 800 &&
  !/<\/?[a-z][^>]*>/i.test(v)

const routes = {
  use: 'Use now',
  derive: 'Derive',
  connect: 'Connect',
  collect: 'Start collecting',
  manual: 'Investigate manually',
}
const availability = {
  reported: 'Reported available',
  missing: 'Reported missing',
  unknown: 'Verify availability',
}

// Only fixed diagnostics and known schema keys belong here. Native parse errors can include reply text.
export class PlannerReplyError extends Error {}

function validateBrief(items) {
  if (!Array.isArray(items) || !items.length)
    throw new PlannerReplyError('The data brief was empty or malformed.')
  return items
    .map((item, index) => {
      const {
        name,
        priority,
        route,
        availability: status,
        inputs,
        method,
        decision,
      } = item ?? {}
      const label = 'Data brief item ' + (index + 1)
      for (const [key, value] of Object.entries({
        name,
        inputs,
        method,
        decision,
        route,
        availability: status,
      })) {
        if (!valid(value))
          throw new PlannerReplyError(
            label + ' had missing or invalid ' + key + '.',
          )
      }
      if (
        !['first', 'later'].includes(priority) ||
        !Object.hasOwn(routes, route) ||
        !Object.hasOwn(availability, status)
      )
        throw new PlannerReplyError(
          label + ' had an unknown priority, route or availability.',
        )
      if (route === 'use' && status !== 'reported')
        throw new PlannerReplyError(
          label + ' treated unverified data as available.',
        )
      return {
        name,
        priority,
        route,
        availability: status,
        inputs,
        method,
        decision,
      }
    })
    .sort(
      (a, b) => Number(a.priority === 'later') - Number(b.priority === 'later'),
    )
}

export function briefEntries(p) {
  if (!p.dataBrief?.length)
    return [
      ['What to measure', p.measure || p.topic],
      ['What to protect', p.counter],
      [
        'Verify availability',
        p.preparation ||
          'Check a sample for an identifier, dates, outcomes and unresolved cases.',
      ],
      ['Collection plan', p.collection],
      ['Next check', p.check],
    ].filter(([, value]) => value)
  return p.dataBrief.map((item) => [
    (item.priority === 'first' ? 'First' : 'Later') + ' · ' + item.name,
    routes[item.route] +
      ' · ' +
      availability[item.availability] +
      '\n' +
      item.inputs +
      '\n' +
      item.method +
      '\nDecision — ' +
      item.decision,
  ])
}

export function briefMarkdown(p) {
  return [
    '# Data brief',
    p.decision || p.topic,
    ...briefEntries(p).map(
      ([title, body]) => '## ' + title + '\n\n' + body.replaceAll('\n', '\n\n'),
    ),
  ].join('\n\n')
}

function updateTakeaways(previous, { takeaways = [], removeTakeaways = [] }) {
  if (
    !Array.isArray(takeaways) ||
    !Array.isArray(removeTakeaways) ||
    !removeTakeaways.every(valid)
  )
    throw new PlannerReplyError('The coaching takeaway changes were malformed.')
  const items = new Map(previous.map((item) => [titleKey(item.name), item]))
  for (const name of removeTakeaways) items.delete(titleKey(name))
  for (const [index, item] of takeaways.entries()) {
    if (
      !item ||
      !Object.hasOwn(groups, item.kind) ||
      ![item.name, item.why, item.check, item.question].every(valid)
    )
      throw new PlannerReplyError(
        'Coaching takeaway ' + (index + 1) + ' was incomplete or invalid.',
      )
    items.set(titleKey(item.name), {
      kind: item.kind,
      name: item.name.trim(),
      why: item.why.trim(),
      check: item.check.trim(),
      question: item.question.trim(),
    })
  }
  return [...items.values()]
}

export function takeawayGroups(plan) {
  return Object.entries(groups)
    .map(([kind, title]) => ({
      kind,
      title,
      items: (plan.takeaways || []).filter((item) => item.kind === kind),
    }))
    .filter((group) => group.items.length)
}

function plainReply(text) {
  const prose = text.trim()
  if (
    !valid(prose) ||
    !/^\p{L}[^{}\[\]`<>?]*[.!?]$/u.test(prose) ||
    !/\s/.test(prose) ||
    /https?:\/\//i.test(prose)
  )
    return
  if (!prose.endsWith('?'))
    return {
      reply: prose,
      nextQuestion: 'What would you like to explore next?',
    }
  const split = prose.match(/^(.*[.!])\s+([^.!?]+\?)$/s)
  return { reply: split?.[1] ?? '', nextQuestion: split?.[2] ?? prose }
}

export function aiTurn(text, context, finish) {
  const { question, message, plan: previous, recent } = JSON.parse(context)
  let parsed
  try {
    parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
  } catch {
    // Some routes can return prose despite the requested schema. Accept only a
    // complete, normally stopped chat message. Never infer a patch from prose.
    const chat = finish === 'stop' && plainReply(text)
    if (chat)
      return {
        ai: true,
        textOnly: true,
        question,
        answer: message,
        plan: previous,
        ...chat,
      }
    throw new PlannerReplyError('The AI reply was not valid JSON.')
  }
  const { reply, plan: draft } = parsed ?? {}
  const nextQuestion =
    typeof parsed?.nextQuestion === 'string'
      ? parsed.nextQuestion.trim()
      : undefined
  if (!valid(reply))
    throw new PlannerReplyError(
      'The coach’s explanation was missing or invalid.',
    )
  if (reply.includes('?'))
    throw new PlannerReplyError(
      'The coach mixed a question into its explanation.',
    )
  if (
    nextQuestion === undefined ||
    (nextQuestion && (!valid(nextQuestion) || !/^[^?]+\?$/.test(nextQuestion)))
  )
    throw new PlannerReplyError(
      'The follow-up question was missing or malformed.',
    )
  if (!draft || typeof draft !== 'object' || Array.isArray(draft))
    throw new PlannerReplyError('The plan update was missing or malformed.')
  const plan = { ...previous }
  const { removeFields = [] } = draft
  if (
    !Array.isArray(removeFields) ||
    removeFields.some(
      (key) =>
        !fields.removeFields.items.enum.includes(key) || draft[key] != null,
    )
  )
    throw new PlannerReplyError('The plan field removals were invalid.')
  for (const key of removeFields) delete plan[key]
  if (draft.dataBrief != null) plan.dataBrief = validateBrief(draft.dataBrief)
  if (draft.takeaways !== undefined || draft.removeTakeaways !== undefined)
    plan.takeaways = updateTakeaways(previous.takeaways || [], draft)
  for (const key of planKeys) {
    if (draft[key] == null || draft[key] === '') continue
    if (!valid(draft[key]))
      throw new PlannerReplyError('Invalid plan field “' + key + '”.')
    plan[key] = draft[key].trim()
  }
  // Null or omitted fields inherit the saved values. Only the merged pair must be complete.
  const pair = ['measure', 'why', 'counter', 'cost']
  const missing = pair.filter((key) => !valid(plan[key]))
  if (missing.length && pair.some((key) => plan[key] != null))
    throw new PlannerReplyError(
      'The KPI and countermeasure were missing ' + missing.join(', ') + '.',
    )
  plan.topic ||= previous.topic || recent[0]?.answer || message
  const turn = {
    ai: true,
    question,
    answer: message,
    reply,
    nextQuestion,
    plan,
  }
  const edits = draft.supersedes ?? []
  if (
    !Array.isArray(edits) ||
    edits.some((edit) => !valid(edit?.from) || !valid(edit?.to))
  )
    throw new PlannerReplyError('The definition changes were malformed.')
  const changes = replacements(previous, plan, edits)
  if (changes.length) {
    turn.replacements = changes
    const removed = new Set(changes.map((change) => titleKey(change.from)))
    if (plan.takeaways)
      plan.takeaways = plan.takeaways.filter(
        (item) => !removed.has(titleKey(item.name)),
      )
  }
  const retired = [
    ...(draft.removeTakeaways || []),
    ...changes.map((change) => change.from),
  ]
  if (retired.length) turn.retired = retired
  turn.plan = workingPlan([{ plan: previous }, turn])
  return turn
}

export function planEntries(p) {
  const entries = [
    ['Decision', p.decision || p.topic],
    ['Next check', p.check],
    ['Suggested KPI', p.measure],
    ['Why', p.why],
    ['Possible harm', p.risk],
    ['Countermeasure', p.counter],
    ['What it protects', p.cost],
    ...(p.support ? [['Other signals to consider', p.support]] : []),
    [
      p.goal ? 'Goal' : 'Suggested goal',
      p.goal ||
        p.goalIdea ||
        (p.measure &&
          'Establish a baseline for ' +
            p.measure +
            ' before choosing a target and date.'),
    ],
    ['Reconsider if', p.limit],
    ...takeawayGroups(p).map(({ title, items }) => [title, items]),
    ['Evidence (reported)', p.data],
    ['Preparation', p.preparation],
    ...(p.missing || p.collection ? [['Collection plan', p.collection]] : []),
    ['Topic', p.topic],
    [
      'Dashboard layout',
      p.layout ||
        'Start with the KPI and its main countermeasure. Group supporting measures and other costs below them. Show matching dates, groups and sample sizes. Put each trap beside the result it could distort, with a manual check for missing evidence.',
    ],
  ]
  entries.push(...historyEntries(p))
  return entries
}

export function planMarkdown(p, openQuestion) {
  const parts = ['# Dashboard plan']
  if (openQuestion) parts.push('## Still to decide\n' + openQuestion)
  for (const [name, value] of planEntries(p)) {
    if (Array.isArray(value)) {
      parts.push('## ' + name)
      for (const item of value)
        parts.push(
          '### ' +
            item.name +
            '\n' +
            item.why +
            '\n\n**Check** ' +
            item.check +
            '\n\n**Discuss** ' +
            item.question,
        )
      continue
    }
    parts.push('## ' + name + '\n' + (value || 'Still open'))
  }
  return [...parts, briefMarkdown(p).replace(/^#/gm, '##')].join('\n\n')
}
