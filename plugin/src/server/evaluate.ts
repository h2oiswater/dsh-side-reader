/**
 * Model review of one saved "用自己的话说一遍" attempt.
 *
 * The evaluator is deliberately read-only about card content: it receives the
 * stored book/chapter/card, the saved attempt, and the earlier rounds, builds a
 * grounded prompt (the relevant book pages, fenced as data), streams one
 * completion, validates the review shape, then attaches it to the attempt in
 * the notes store. A failed model call never loses the saved answer.
 */

import type {
  BookDetail,
  Card,
  Chapter,
  EvaluateNoteRequest,
  NoteAttempt,
  NoteAttemptResponse,
  NoteEvaluation,
  NoteDeviation,
} from '../shared/types.ts'
import { buildEvaluationContext, buildEvaluationPrompts } from './evaluation-prompt.ts'
import {
  cancelledError,
  consumeLlmStream,
  GenerateError,
  generateErrorFromUnknown,
  reasoningEffortFor,
  resolveLlmRoute,
  routingSessionId,
  timeoutError,
  type GetService,
  type LlmGenerateOptions,
  type LlmStreamChunk,
} from './llm.ts'
import type { NotesStore } from './notes.ts'
import { cardNoteKey } from './notes.ts'
import { extractJson } from './card-validate.ts'
import { isValidBookId } from './store.ts'

/** Wall-clock budget for one review; attempts are short, the chapter may be long. */
export const EVALUATION_TIMEOUT_MS = 90_000
/** Enough for verdict + a few concrete corrections. */
export const EVALUATION_MAX_TOKENS = 1_500
/** Judgement should stay stable; 0.2 keeps wording natural without drifting. */
export const EVALUATION_TEMPERATURE = 0.2
/** Provider-neutral purpose tag for the adapter's transport metadata. */
export const EVALUATION_PURPOSE = 'pdf2card-evaluation'

/** The model-facing review shape before host metadata is added. */
export type ParsedEvaluation = Omit<NoteEvaluation, 'model' | 'evaluatedAt'>

export interface EvaluationDeps {
  store: { get(id: string): Promise<BookDetail | null> }
  notes: NotesStore
  getService: GetService
  config?: { provider?: string; model?: string }
  logger?: { info(message: string): void; warn?(message: string): void }
}

export interface CardEvaluator {
  evaluate(request: EvaluateNoteRequest, signal: AbortSignal): Promise<NoteAttemptResponse>
}

/** Validate an untrusted `/evaluate` body before any book or model work. */
export function validateEvaluateRequest(payload: unknown): EvaluateNoteRequest {
  if (!isRecord(payload)) {
    throw new GenerateError(400, 'invalid-request', 'Expected a JSON body with bookId, chapterIndex, cardId, attemptId.')
  }
  const bookId = typeof payload.bookId === 'string' ? payload.bookId : ''
  if (!isValidBookId(bookId)) throw new GenerateError(400, 'invalid-request', 'Not a valid book id.')
  const chapterIndex = payload.chapterIndex
  if (typeof chapterIndex !== 'number' || !Number.isInteger(chapterIndex) || chapterIndex < 0) {
    throw new GenerateError(400, 'chapter-out-of-range', 'chapterIndex must be a non-negative integer.')
  }
  const cardId = optionalString(payload, 'cardId')
  if (cardId === undefined) throw new GenerateError(400, 'invalid-request', 'cardId must be a non-empty string.')
  const attemptId = optionalString(payload, 'attemptId')
  if (attemptId === undefined) throw new GenerateError(400, 'invalid-request', 'attemptId must be a non-empty string.')
  const sessionId = optionalString(payload, 'sessionId')
  const provider = optionalString(payload, 'provider')
  const model = optionalString(payload, 'model')
  return {
    bookId,
    chapterIndex,
    cardId,
    attemptId,
    ...(sessionId === undefined ? {} : { sessionId }),
    ...(provider === undefined ? {} : { provider }),
    ...(model === undefined ? {} : { model }),
  }
}

/** Load the exact book/chapter/card an evaluation names, or throw a coded error. */
export async function requireCard(
  store: { get(id: string): Promise<BookDetail | null> },
  bookId: string,
  chapterIndex: number,
  cardId: string,
): Promise<{ book: BookDetail; chapter: Chapter; card: Card }> {
  const book = await store.get(bookId)
  if (book === null) throw new GenerateError(404, 'book-not-found', 'No imported book has that id.')
  const chapter = book.chapters[chapterIndex]
  if (chapter === undefined) {
    const range = book.chapters.length === 0
      ? 'this book has no chapters'
      : `valid indexes are 0–${book.chapters.length - 1}`
    throw new GenerateError(
      400,
      'chapter-out-of-range',
      `Chapter index ${chapterIndex} is outside this book (${range}).`,
    )
  }
  const card = chapter.cards.find(candidate => candidate.id === cardId)
  if (card === undefined) throw new GenerateError(404, 'card-not-found', 'No card with that id in this chapter.')
  return { book, chapter, card }
}

/** Build the evaluator; the Fetch route owns cancellation and HTTP mapping. */
export function createCardEvaluator(deps: EvaluationDeps): CardEvaluator {
  const inFlight = new Set<string>()

  return {
    async evaluate(request, signal) {
      const normalized = validateEvaluateRequest(request)
      const key = `${normalized.bookId}:${normalized.chapterIndex}:${normalized.cardId}:${normalized.attemptId}`
      if (inFlight.has(key)) {
        throw new GenerateError(409, 'already-evaluating', 'This attempt is already being evaluated.')
      }
      inFlight.add(key)
      const started = performance.now()
      try {
        return await runEvaluation(deps, normalized, signal, started)
      } catch (error) {
        const code = error instanceof GenerateError ? error.code : 'internal'
        deps.logger?.warn?.(
          `[pdf2card] evaluation ${normalized.bookId}:${normalized.chapterIndex}:${normalized.cardId} failed: ${code}`,
        )
        throw error
      } finally {
        inFlight.delete(key)
      }
    },
  }
}

async function runEvaluation(
  deps: EvaluationDeps,
  request: EvaluateNoteRequest,
  signal: AbortSignal,
  started: number,
): Promise<NoteAttemptResponse> {
  if (signal.aborted) throw cancelledError()

  const target = await requireCard(deps.store, request.bookId, request.chapterIndex, request.cardId)
  const notes = await deps.notes.get(request.bookId)
  const cardNote = notes.cards[cardNoteKey(request.chapterIndex, request.cardId)]
  const attempt = cardNote?.attempts.find(entry => entry.id === request.attemptId)
  if (cardNote === undefined || attempt === undefined) {
    throw new GenerateError(404, 'attempt-not-found', 'This saved attempt no longer exists.')
  }

  const ready = await resolveLlmRoute({
    getService: deps.getService,
    request,
    config: deps.config,
    signal,
  })
  const prompts = buildEvaluationPrompts({
    book: target.book,
    chapter: target.chapter,
    chapterIndex: request.chapterIndex,
    card: target.card,
    attempt,
    previousAttempts: cardNote.attempts.filter(entry => entry.id !== attempt.id),
  })

  const deadline = new AbortController()
  const timer = setTimeout(() => deadline.abort(), EVALUATION_TIMEOUT_MS)
  timer.unref()
  const callSignal = AbortSignal.any([signal, deadline.signal])
  const effort = reasoningEffortFor(ready.info)
  const label = `${ready.route.provider}/${ready.route.model}`
  const options: LlmGenerateOptions = {
    provider: ready.route.provider,
    model: ready.route.model,
    system: prompts.system,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompts.user }] }],
    maxTokens: EVALUATION_MAX_TOKENS,
    temperature: EVALUATION_TEMPERATURE,
    sessionId: routingSessionId(
      request.sessionId,
      `pdf2card-eval-${request.bookId}-${request.chapterIndex}-${request.cardId}`,
    ),
    purpose: EVALUATION_PURPOSE,
    signal: callSignal,
    ...(effort === undefined ? {} : { reasoningEffort: effort }),
  }

  try {
    let stream: AsyncIterable<LlmStreamChunk>
    try {
      stream = ready.llm.stream(options)
    } catch (error) {
      if (signal.aborted) throw cancelledError()
      if (deadline.signal.aborted) throw timeoutError()
      throw generateErrorFromUnknown(error, ready.route)
    }
    const completion = await consumeLlmStream(stream, {
      requestSignal: signal,
      timeoutSignal: deadline.signal,
      route: ready.route,
    })
    if (signal.aborted) throw cancelledError()
    if (deadline.signal.aborted) throw timeoutError()

    const parsed = parseEvaluationText(completion.text)
    if (parsed === null) {
      throw new GenerateError(
        502,
        'invalid-evaluation',
        'The model did not return a valid review. The saved attempt is safe; please try again.',
      )
    }
    const evaluation: NoteEvaluation = {
      ...parsed,
      model: label,
      evaluatedAt: new Date().toISOString(),
    }
    const saved = await deps.notes.setEvaluation(
      request.bookId,
      request.chapterIndex,
      request.cardId,
      request.attemptId,
      evaluation,
    )
    deps.logger?.info(
      `[pdf2card] evaluated ${label} verdict=${evaluation.verdict} score=${evaluation.score} `
      + `usage=${completion.usage ? `${completion.usage.inputTokens ?? 0}/${completion.usage.outputTokens ?? 0}` : 'n/a'} `
      + `elapsed=${Math.round(performance.now() - started)}ms`,
    )
    return saved
  } finally {
    clearTimeout(timer)
  }
}

/** Read the model's JSON review defensively; malformed reviews are rejected whole. */
export function parseEvaluationText(text: string): ParsedEvaluation | null {
  let value: unknown
  try {
    value = extractJson(text)
  } catch {
    return null
  }
  if (!isRecord(value)) return null

  const verdict = readVerdict(value.verdict)
  const score = readScore(value.score, verdict)
  const summary = readText(value.summary, 800)
  const suggestion = readText(value.suggestion, 800)
  if (verdict === null || score === null || summary === null || suggestion === null) return null

  const deviations: NoteDeviation[] = []
  for (const entry of readArray(value.deviations)) {
    if (!isRecord(entry)) continue
    const claim = readText(entry.claim, 500)
    const correction = readText(entry.correction, 500)
    if (claim === null || correction === null) continue
    const source = readText(entry.source, 120)
    deviations.push({ claim, correction, ...(source === null ? {} : { source }) })
    if (deviations.length >= 5) break
  }

  return {
    verdict,
    score,
    summary,
    strengths: readStringList(value.strengths, 5, 400),
    deviations,
    missing: readStringList(value.missing, 5, 400),
    suggestion,
  }
}

function readVerdict(value: unknown): NoteEvaluation['verdict'] | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim().toLowerCase()
  if (normalized === 'accurate' || normalized === 'correct' || normalized === 'good') return 'accurate'
  if (normalized === 'partial' || normalized === 'partially-correct' || normalized === 'mixed') return 'partial'
  if (normalized === 'off' || normalized === 'incorrect' || normalized === 'wrong') return 'off'
  return null
}

function readScore(value: unknown, verdict: NoteEvaluation['verdict'] | null): number | null {
  let score: number | undefined
  if (typeof value === 'number' && Number.isFinite(value)) score = value
  else if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) score = Number(value)
  if (score === undefined) {
    if (verdict === 'accurate') return 85
    if (verdict === 'partial') return 60
    if (verdict === 'off') return 30
    return null
  }
  return Math.max(0, Math.min(100, Math.round(score)))
}

function readText(value: unknown, limit: number): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '') return null
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`
}

function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function readStringList(value: unknown, max: number, limit: number): string[] {
  const out: string[] = []
  for (const entry of readArray(value)) {
    const text = readText(entry, limit)
    if (text === null) continue
    out.push(text)
    if (out.length >= max) break
  }
  return out
}

function optionalString(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new GenerateError(400, 'invalid-request', `${key} must be a non-empty string when provided.`)
  }
  return value.trim()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
