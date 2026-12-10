/**
 * Splain smoke test: one narrated video from a synthetic code example.
 * Run: npx tsx scripts/test-splain-video.ts
 *
 * Needs SPLAIN_API_KEY in the environment (set it in .env.local for the app).
 * The payload holds only the synthetic snippet below: no project files,
 * no customer data and no credentials. It makes at most one create call.
 */
import {
  createExplainer,
  getSplainRuntimeStatus,
  waitForExplainer,
} from '../shared/lib/splain/client.ts'

// Synthetic example written for this test only. It is not part of the project.
const SYNTHETIC_CODE = `function sumEven(numbers) {
  return numbers.filter((n) => n % 2 === 0).reduce((a, b) => a + b, 0)
}`

const QUESTION = `Explain this small JavaScript function to a beginner in one minute, step by step.
This is a synthetic code example for a smoke test of the explainer API.

${SYNTHETIC_CODE}`

async function main() {
  const status = getSplainRuntimeStatus()
  if (!status.configured) {
    console.error('SPLAIN_API_KEY is not set. Put it in .env.local, then run this script again.')
    process.exit(1)
  }

  const created = await createExplainer({
    question: QUESTION,
    language: 'en',
    length: 0.5,
    audience: 'restricted',
    idempotencyKey: `sitepilot-splain-smoke-${Date.now()}`,
  })

  if (!created.ok) {
    console.error(`Splain create failed: ${created.code ?? 'error'} - ${created.error}`)
    process.exit(1)
  }

  const explainer = created.data
  console.log(`created: ${explainer.id} (status ${explainer.status})`)
  console.log(`url: ${explainer.url}`)

  const finished = await waitForExplainer(explainer.id, { timeoutMs: 180000, intervalMs: 10000 })
  if (!finished.ok) {
    console.error(`Splain read failed: ${finished.code ?? 'error'} - ${finished.error}`)
    process.exit(1)
  }

  const result = finished.data
  console.log(`final status: ${result.status}`)
  if (result.title) console.log(`title: ${result.title}`)
  if (result.error) console.log(`error: ${result.error}`)
  if (result.problems.length > 0) console.log(`slides without a picture: ${result.problems.length}`)
  console.log(`url: ${result.url}`)
  if (result.status !== 'ready') process.exit(1)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Splain smoke test failed')
  process.exit(1)
})