import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { commonMetrics } from '../src/lib/planner/starters.ts'
import { plannerInstructions } from '../src/lib/planner/engine.mjs'

const root = process.argv[2]
if (!root) throw new Error('Pass the path to the Golden Insights checkout.')
const golden = await import(
  pathToFileURL(resolve(root, 'extension/planner.mjs'))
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
]) {
  const source = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
  assert.equal(
    source(new URL('../src/lib/planner/' + file, import.meta.url)),
    source(resolve(root, 'extension', file)),
    'Planner diagram implementations differ in ' + file,
  )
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
