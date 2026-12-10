/**
 * @file shared/lib/splain/client.ts
 * @purpose shared infrastructure - server-side Splain explainer video client
 * @safe-to-edit CAREFUL
 * @affects shared infrastructure (outbound video generation)
 * @depends-on nothing
 */

/**
 * Splain API: turns a question into a narrated explainer video.
 * Server-side only. Set SPLAIN_API_KEY in the environment (never commit it).
 * Docs: https://splain.it/developers
 */

const SPLAIN_BASE_URL = 'https://splain.it/api/v1'

export type SplainAudience = 'restricted' | 'org' | 'public'
export type SplainOrientation = 'landscape' | 'portrait'
export type SplainStatus = 'generating' | 'ready' | 'failed'

export type SplainProblem = {
  slide: number
  title: string | null
  problem: string
}

export type SplainExplainer = {
  id: string
  url: string
  status: SplainStatus
  error: string | null
  changing: boolean
  title: string | null
  language: string | null
  length: number
  orientation: SplainOrientation
  cite_files: boolean
  embed_code: string | null
  video_url: string | null
  problems: SplainProblem[]
}

export type CreateSplainExplainerInput = {
  question: string
  language?: string
  /** Minutes of narration: more than 0 and at most 10. Default 2. */
  length?: number
  orientation?: SplainOrientation
  /** Default restricted, so a generated video is not public by accident. */
  audience?: SplainAudience
  idempotencyKey?: string
}

export type SplainResult<T> =
  | { ok: true; data: T }
  | {
      ok: false
      /** true when SPLAIN_API_KEY is missing, so nothing was sent */
      skipped: boolean
      status: number | null
      code: string | null
      error: string
    }

export function getSplainRuntimeStatus() {
  const configured = Boolean(process.env.SPLAIN_API_KEY?.trim())
  return {
    configured,
    baseUrl: SPLAIN_BASE_URL,
    hint: configured
      ? null
      : 'Set SPLAIN_API_KEY in .env.local to generate narrated videos.',
  }
}

export async function createExplainer(
  input: CreateSplainExplainerInput
): Promise<SplainResult<SplainExplainer>> {
  const apiKey = readApiKey()
  if (!apiKey) return missingKeyResult()

  const question = (input.question ?? '').trim()
  if (!question) {
    return {
      ok: false,
      skipped: false,
      status: null,
      code: 'invalid_question',
      error: 'question is empty',
    }
  }
  if (question.length > 12000) {
    return {
      ok: false,
      skipped: false,
      status: null,
      code: 'invalid_question',
      error: 'question is longer than 12000 characters',
    }
  }
  const length = input.length ?? 2
  if (!Number.isFinite(length) || length <= 0 || length > 10) {
    return {
      ok: false,
      skipped: false,
      status: null,
      code: 'invalid_length',
      error: 'length must be more than 0 and at most 10 minutes',
    }
  }

  const body: Record<string, unknown> = {
    question,
    length,
    audience: input.audience ?? 'restricted',
  }
  if (input.language) body.language = input.language
  if (input.orientation) body.orientation = input.orientation

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }
  if (input.idempotencyKey) headers['Idempotency-Key'] = input.idempotencyKey

  return request<SplainExplainer>('POST', '/explainers', headers, body)
}

export async function getExplainer(id: string): Promise<SplainResult<SplainExplainer>> {
  const apiKey = readApiKey()
  if (!apiKey) return missingKeyResult()

  const explainerId = (id ?? '').trim()
  if (!explainerId) {
    return {
      ok: false,
      skipped: false,
      status: null,
      code: 'not_found',
      error: 'explainer id is empty',
    }
  }

  return request<SplainExplainer>(
    'GET',
    `/explainers/${encodeURIComponent(explainerId)}`,
    { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
    null
  )
}

/**
 * Reads the explainer until its status is ready or failed.
 * A video takes a minute or more, so poll instead of holding the first call.
 */
export async function waitForExplainer(
  id: string,
  options: { timeoutMs?: number; intervalMs?: number } = {}
): Promise<SplainResult<SplainExplainer>> {
  const timeoutMs = options.timeoutMs ?? 200000
  const intervalMs = options.intervalMs ?? 10000
  const deadline = Date.now() + timeoutMs
  let last: SplainResult<SplainExplainer> | null = null

  while (Date.now() < deadline) {
    last = await getExplainer(id)
    if (!last.ok) return last
    if (last.data.status === 'ready' || last.data.status === 'failed') return last
    await sleep(Math.min(intervalMs, Math.max(1000, deadline - Date.now())))
  }

  if (last && last.ok) return last

  return {
    ok: false,
    skipped: false,
    status: null,
    code: 'timeout',
    error: 'explainer is still generating',
  }
}

function readApiKey(): string | null {
  const key = process.env.SPLAIN_API_KEY?.trim()
  return key ? key : null
}

function missingKeyResult<T>(): SplainResult<T> {
  return {
    ok: false,
    skipped: true,
    status: null,
    code: 'not_configured',
    error: 'SPLAIN_API_KEY is not set',
  }
}

async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  headers: Record<string, string>,
  body: Record<string, unknown> | null
): Promise<SplainResult<T>> {
  try {
    const res = await fetch(`${SPLAIN_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
    const payload = (await res.json().catch(() => null)) as
      | (T & { error?: { code?: string; message?: string } })
      | null

    if (!res.ok) {
      const err = payload && typeof payload === 'object' ? payload.error : null
      return {
        ok: false,
        skipped: false,
        status: res.status,
        code: err?.code ?? null,
        error: err?.message || `Splain HTTP ${res.status}`,
      }
    }
    if (!payload) {
      return {
        ok: false,
        skipped: false,
        status: res.status,
        code: null,
        error: 'Splain answered with no JSON body',
      }
    }
    return { ok: true, data: payload }
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      status: null,
      code: null,
      error: err instanceof Error ? err.message : 'Splain request failed',
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}