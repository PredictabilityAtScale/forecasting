import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commonMetrics } from '../src/lib/planner/starters.ts'
import { plannerInstructions } from '../src/lib/planner/engine.mjs'
import {
  chartPrompt,
  insightSeed,
  parseTitles,
} from '../src/lib/planner/insights.mjs'

const root = process.argv[2]
if (!root) throw new Error('Pass the path to the Golden Insights checkout.')
const golden = await import(
  pathToFileURL(resolve(root, 'extension/planner.mjs'))
)
const insights = await import(
  pathToFileURL(resolve(root, 'extension/insights.mjs'))
)
assert.equal(
  plannerInstructions,
  golden.plannerInstructions,
  'AI coaching prompts differ',
)

assert.deepEqual(
  commonMetrics.map(
    ({
      prompt,
      inputs,
      measure,
      why,
      counter,
      cost,
      trap,
      risk,
      check,
      question,
    }) => ({
      topic: prompt,
      preparation: inputs,
      measure,
      why,
      counter,
      cost,
      trap,
      risk,
      check,
      question,
    }),
  ),
  golden.starters,
  'Common metric starters differ',
)

const template = new URL(
  '../src/lib/planner/planner-request.json',
  import.meta.url,
)
assert.deepEqual(
  JSON.parse(readFileSync(template, 'utf8')),
  JSON.parse(
    readFileSync(resolve(root, 'extension/planner-request.json'), 'utf8'),
  ),
  'Planner requests or schemas differ',
)

for (const file of [
  'definitions.mjs',
  'balance.mjs',
  'balance-image.mjs',
  'balance.css',
  'credit-notice.mjs',
]) {
  const source = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  assert.equal(
    source(new URL('../src/lib/planner/' + file, import.meta.url)),
    source(resolve(root, 'extension', file)),
    'Planner diagram implementations differ in ' + file,
  )
}

// Compare title-only plans without importing any browser or dashboard integration.
for (const titles of [
  [
    'Sales by Genre',
    'Top Customer States by Profit',
    'Quarterly Sales Trend',
    'Sales by Product Format',
  ],
  [
    'Renewal rate',
    'Average spend',
    'Order count',
    'PE Ratio by Industry',
    'Market Cap by Company',
  ],
  ['Revenue', 'Contribution margin', 'Revenue'],
  ['Wait time'],
  commonMetrics.map(({ prompt }) => prompt),
]) {
  const labels = parseTitles(titles.join('\n'))
  assert.deepEqual(
    labels,
    insights.dashboardLabels({
      metrics: [],
      charts: titles.map((title) => ({ title })),
    }),
  )
  for (const focus of labels) {
    const expected = insights.insightSeed(labels, focus)
    const actual = insightSeed(labels, focus)
    for (const key of ['plan', 'reply', 'nextQuestion']) {
      assert.deepEqual(
        actual[key],
        expected[key],
        'Insights differ for ' + focus.name + ' · ' + key,
      )
    }
    for (const item of actual.plan.takeaways) {
      assert.equal(
        chartPrompt(focus.name, item, labels),
        insights.goldenPrompt(focus.name, item, labels),
      )
    }
  }
}

// Run the same scenarios against the web engine without changing either checkout.
const suite = readFileSync(resolve(root, 'test/planner.test.mjs'), 'utf8')
const reference = '../extension/planner.mjs'
assert.ok(suite.includes(reference), 'Check the Golden Insights planner import')
const engine = new URL('../src/lib/planner/engine.mjs', import.meta.url)
const run = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--input-type=module'],
  {
    input: suite
      .replaceAll(reference, engine.href)
      .replaceAll('../extension/planner-request.json', template.href),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
)
if (run.error) throw run.error
process.exitCode = run.status ?? 1
