import { readFile, writeFile } from 'node:fs/promises'
import { createPromptOpsKit } from 'promptopskit'

// Render the fixed request offline and
// supply only the user's context and session credentials at send time.
const kit = createPromptOpsKit({ sourceDir: './prompts', mode: 'source-only' })
const { request } = await kit.renderPrompt({
  path: 'planner',
  provider: 'usagetap',
  strict: true,
  variables: { context: 'CONTEXT' },
  usagetap: { apiKey: 'offline-placeholder' },
})
const { messages, ...settings } = request.body
if (
  messages.length !== 2 ||
  messages[0].role !== 'system' ||
  messages[1].role !== 'user' ||
  messages[1].content !== 'CONTEXT' ||
  !settings.response_format?.json_schema?.strict
) {
  throw new Error(
    'Expected a system prompt, a single context slot and a strict planner schema.',
  )
}
const file = new URL('../src/lib/planner/planner-request.json', import.meta.url)
const result =
  JSON.stringify({ ...settings, messages: [messages[0]] }, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if ((await readFile(file, 'utf8')).replaceAll('\r\n', '\n') !== result)
    throw new Error('Planner request is stale. Run npm run build:planner.')
} else {
  await writeFile(file, result)
}
