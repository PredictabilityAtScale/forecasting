import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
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

// Run the same scenarios against the web engine without changing either checkout.
const suite = readFileSync(resolve(root, 'test/planner.test.mjs'), 'utf8')
const reference = '../extension/planner.mjs'
assert.ok(suite.includes(reference), 'Check the Golden Insights planner import')
const engine = new URL('../src/lib/planner/engine.mjs', import.meta.url)
const run = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--input-type=module'],
  {
    input: suite.replaceAll(reference, engine.href),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
)
if (run.error) throw run.error
process.exitCode = run.status ?? 1
