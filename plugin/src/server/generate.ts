/**
 * On-demand rich-card generation for one chapter.
 *
 * Pipeline: validate request → load book → build chapter prompt → resolve and
 * probe a model route → stream one completion → parse/validate (with exactly
 * one repair attempt) → map onto `Card[]` → persist only that chapter's cards.
 *
 * Concurrency: one in-flight request per `bookId:chapterIndex` (duplicates get
 * 409 `already-running`) and at most two model calls across the plugin.
 * Cancellation and the per-request deadline abort the stream and never persist.
 */

import type {
  BookDetail, GenerateCardsRequest, GenerateCardsResponse, GenerationMeta, GenerationUsage,
} from '../shared/types.ts'
import {
  buildCardPrompts,
  buildChapterSource,
  buildRepairPrompts,
  looksLikeProgrammingChapter,
  MAX_CHAPTER_CHARS,
  type CardPromptPair,
  type CardPromptInput,
  type OutputLanguage,
} from './card-prompt.ts'
import {
  createValidationContext,
  extractJson,
  validateDeck,
  type DeckValidation,
  type ValidationContext,
} from './card-validate.ts'
import { messageOf } from './errors.ts'
import {
  cancelledError,
  consumeLlmStream,
  generateErrorFromUnknown,
  GenerateError,
  reasoningEffortFor,
  resolveLlmRoute,
  routingSessionId,
  timeoutError,
  type LlmCompletion,
  type LlmGenerateOptions,
  type LlmStreamChunk,
  type LlmTokenUsage,
  type ReadyLlmRoute,
} from './llm.ts'
import { isValidBookId } from './store.ts'

export { GenerateError } from './llm.ts'

/** Wall-clock budget for both the first call and the repair call together. */
export const GENERATE_TIMEOUT_MS = 150_000
/** Explicit output cap: enough for 4–8 cards with two code figures each. */
export const GENERATE_MAX_TOKENS = 8192
/** Low temperature keeps field names and code transcription stable. */
export const GENERATE_TEMPERATURE = 0.25
/** Provider-neutral purpose tag attached to the request when adapters read it. */
export const GENERATE_PURPOSE = 'pdf2card-cards'
/** Maximum simultaneous model calls for this plugin. */
export const GENERATE_CONCURRENCY = 2

/**
 * Identity a provider adapter can use to route this call.
 *
 * The reader forwards the chatting Session id, which OpenCode-family providers
 * turn into their required `x-opencode-session` header. Opening the shelf
 * outside a Session has no such id, so a stable chapter-scoped fallback keeps
 * the same provider usable (and retries cache-friendly) instead of sending a
 * request the adapter rejects.
 */
export function generationSessionId(
  request: Pick<GenerateCardsRequest, 'bookId' | 'chapterIndex' | 'sessionId'>,
): string {
  return routingSessionId(request.sessionId, `pdf2card-${request.bookId}-${request.chapterIndex}`)
}

/** The store operations generation needs; the file-backed store adds `update`. */
export interface GeneratorDeps {
  store: {
    get(id: string): Promise<BookDetail | null>
    update(detail: BookDetail): Promise<void>
  }
  getService(name: string): unknown
  config?: { provider?: string; model?: string; outputLanguage?: OutputLanguage }
  logger?: { info(message: string): void; warn?(message: string): void }
}

/** The generator the Fetch route calls. */
export interface CardGenerator {
  generate(request: GenerateCardsRequest, signal: AbortSignal): Promise<GenerateCardsResponse>
}

/**
 * Validate an untrusted JSON body before it reaches the generator. The Fetch
 * route should call this; it throws `GenerateError` with a 400 on bad shapes.
 */
export function validateGenerateRequest(payload: unknown): GenerateCardsRequest {
  if (!isRecord(payload)) {
    throw new GenerateError(400, 'invalid-request', 'Expected a JSON body with bookId and chapterIndex.')
  }
  const bookId = typeof payload.bookId === 'string' ? payload.bookId : ''
  if (!isValidBookId(bookId)) {
    throw new GenerateError(400, 'invalid-request', 'Not a valid book id.')
  }
  const chapterIndex = payload.chapterIndex
  if (typeof chapterIndex !== 'number' || !Number.isInteger(chapterIndex) || chapterIndex < 0) {
    throw new GenerateError(400, 'chapter-out-of-range', 'chapterIndex must be a non-negative integer.')
  }

  const sessionId = optionalString(payload, 'sessionId')
  const provider = optionalString(payload, 'provider')
  const model = optionalString(payload, 'model')
  let language: 'zh' | 'book' | undefined
  if (payload.language !== undefined && payload.language !== null) {
    if (payload.language !== 'zh' && payload.language !== 'book') {
      throw new GenerateError(400, 'invalid-request', 'language must be "zh" or "book".')
    }
    language = payload.language
  }

  return {
    bookId,
    chapterIndex,
    ...(sessionId ? { sessionId } : {}),
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    ...(language ? { language } : {}),
  }
}

/** Build the generator; the integrator owns the store and service accessor. */
export function createCardGenerator(deps: GeneratorDeps): CardGenerator {
  const inFlight = new Set<string>()
  const semaphore = new Semaphore(GENERATE_CONCURRENCY)
  const saves = new SaveQueue()

  return {
    async generate(request, signal) {
      const started = performance.now()
      const normalized = validateGenerateRequest(request)
      const requestSignal = signal ?? new AbortController().signal
      const key = `${normalized.bookId}:${normalized.chapterIndex}`
      if (inFlight.has(key)) {
        throw new GenerateError(
          409,
          'already-running',
          'This chapter is already being generated. Wait for the running request to finish.',
        )
      }
      inFlight.add(key)
      try {
        return await runGeneration(deps, normalized, requestSignal, started, semaphore, saves)
      } catch (error) {
        const code = error instanceof GenerateError ? error.code : 'internal'
        deps.logger?.warn?.(`[pdf2card] generate ${normalized.bookId}:${normalized.chapterIndex} failed: ${code}`)
        throw error
      } finally {
        inFlight.delete(key)
      }
    },
  }
}

async function runGeneration(
  deps: GeneratorDeps,
  request: GenerateCardsRequest,
  signal: AbortSignal,
  started: number,
  semaphore: Semaphore,
  saves: SaveQueue,
): Promise<GenerateCardsResponse> {
  abortIfRequested(signal)

  const book = await deps.store.get(request.bookId)
  if (!book) {
    throw new GenerateError(404, 'book-not-found', 'No imported book has that id.')
  }
  const chapter = book.chapters[request.chapterIndex]
  if (!chapter) {
    const range = book.chapters.length === 0
      ? 'this book has no chapters'
      : `valid indexes are 0–${book.chapters.length - 1}`
    throw new GenerateError(
      400,
      'chapter-out-of-range',
      `Chapter index ${request.chapterIndex} is outside this book (${range}).`,
    )
  }

  const outputLanguage: OutputLanguage = request.language ?? deps.config?.outputLanguage ?? 'zh'
  const sessionId = generationSessionId(request)
  const source = buildChapterSource(chapter)
  const promptInput: CardPromptInput = {
    book,
    chapter,
    chapterIndex: request.chapterIndex,
    source,
    outputLanguage,
    programming: looksLikeProgrammingChapter(source.text),
  }

  await semaphore.acquire(signal)
  try {
    abortIfRequested(signal)
    const ready = await resolveLlmRoute({
      getService: deps.getService,
      request,
      config: deps.config,
      signal,
    })
    const context = createValidationContext(chapter, request.chapterIndex)
    const prompts = buildCardPrompts(promptInput)
    const deadline = createDeadline(GENERATE_TIMEOUT_MS)
    const callSignal = AbortSignal.any([signal, deadline.timeoutSignal])
    try {
      const outcome = await generateDeck(ready, prompts, promptInput, context, {
        requestSignal: signal,
        timeoutSignal: deadline.timeoutSignal,
        callSignal,
        sessionId,
      })

      abortIfRequested(signal)
      if (deadline.timeoutSignal.aborted) throw timeoutError()

      abortIfRequested(signal)
      const generatedAt = new Date().toISOString()
      const modelLabel = `${ready.route.provider}/${ready.route.model}`
      const cards = outcome.validation.cards.map(card => ({
        ...card,
        model: modelLabel,
        generatedAt,
      }))

      // Serialize the read-modify-write of one chapter so a concurrent
      // generation of a *different* chapter of the same book is not lost.
      const nextBook = await saves.run(async () => {
        abortIfRequested(signal)
        const latest = await deps.store.get(request.bookId)
        if (!latest) {
          throw new GenerateError(404, 'book-not-found', 'The book was deleted while cards were being generated.')
        }
        const target = latest.chapters[request.chapterIndex]
        if (!target) {
          throw new GenerateError(400, 'chapter-out-of-range', 'The chapter disappeared while cards were being generated.')
        }
        abortIfRequested(signal)
        const chapters = latest.chapters.map((candidate, index) => (
          index === request.chapterIndex ? { ...candidate, cards } : candidate
        ))
        const next: BookDetail = {
          ...latest,
          chapters,
          cardCount: chapters.reduce((sum, candidate) => sum + candidate.cards.length, 0),
        }
        await deps.store.update(next)
        return next
      })

      const warnings = [...new Set(outcome.warnings)]
      const meta: GenerationMeta = {
        provider: ready.route.provider,
        model: ready.route.model,
        routeSource: ready.source,
        elapsedMs: Math.round(performance.now() - started),
        inputChars: source.inputChars,
        truncated: source.truncated,
        repaired: outcome.repaired,
        dropped: outcome.validation.dropped,
        warnings,
        ...(outcome.usage ? { usage: toGenerationUsage(outcome.usage) } : {}),
      }
      // Log route, usage, and timing only; chapter text and prompt never leave here.
      deps.logger?.info(
        `[pdf2card] generated ${modelLabel} `
        + `usage=${meta.usage ? `${meta.usage.inputTokens}/${meta.usage.outputTokens}` : 'n/a'} `
        + `elapsed=${meta.elapsedMs}ms`,
      )
      return { book: nextBook, meta }
    } finally {
      deadline.dispose()
    }
  } finally {
    semaphore.release()
  }
}

interface GenerateDeckOptions {
  requestSignal: AbortSignal
  timeoutSignal: AbortSignal
  callSignal: AbortSignal
  /** Same identity for the first call and its repair, so routing stays stable. */
  sessionId: string
}

interface GenerateDeckOutcome {
  validation: Extract<DeckValidation, { ok: true }>
  warnings: string[]
  repaired: boolean
  usage?: LlmTokenUsage
}

/** One generation plus at most one repair; returns a deck above the minimum. */
async function generateDeck(
  ready: ReadyLlmRoute,
  prompts: CardPromptPair,
  promptInput: CardPromptInput,
  context: ValidationContext,
  controls: GenerateDeckOptions,
): Promise<GenerateDeckOutcome> {
  const warnings: string[] = []
  if (promptInput.source.truncated) {
    warnings.push(`本章原文超过 ${MAX_CHAPTER_CHARS} 字符，发送给模型前已截断。`)
  }

  const first = await callModel(ready, prompts, controls)
  let usage = first.usage
  if (first.finishKind === 'max-tokens') warnings.push('模型输出达到 max_tokens，结果可能不完整。')

  let validation = parseAndValidate(first.text, context)
  let repaired = false

  if (!validation.ok) {
    repaired = true
    const repairPrompts = buildRepairPrompts(promptInput, first.text, validation.errors)
    const repair = await callModel(ready, repairPrompts, controls)
    usage = combineUsage(usage, repair.usage)
    if (repair.finishKind === 'max-tokens') warnings.push('修复输出达到 max_tokens，结果可能不完整。')
    validation = parseAndValidate(repair.text, context)
    if (!validation.ok) {
      throw new GenerateError(
        422,
        'invalid-cards',
        `The model did not return a valid card deck after one repair: ${summarizeErrors(validation.errors)}`,
      )
    }
    warnings.push('首次输出未通过校验，已自动请求一次修复。')
  }

  warnings.push(...validation.warnings)
  if (promptInput.programming) {
    const withCode = validation.cards.filter(card => card.rich?.officialCode !== undefined).length
    if (withCode === 0) {
      warnings.push('本章是编程材料，但模型没有返回可逐字核对的原书代码；建议对照原文或重新生成。')
    } else if (withCode < Math.ceil(validation.cards.length / 2)) {
      warnings.push(`本章只有 ${withCode} 张卡带原书代码；其余卡片以论证和例子为主，建议对照原文核对。`)
    }
  }
  return { validation, warnings, repaired, ...(usage ? { usage } : {}) }
}

function parseAndValidate(text: string, context: ValidationContext): DeckValidation {
  let deck: unknown
  try {
    deck = extractJson(text)
  } catch (error) {
    return { ok: false, errors: [messageOf(error)], warnings: [], dropped: 0 }
  }
  return validateDeck(deck, context)
}

async function callModel(
  ready: ReadyLlmRoute,
  prompts: CardPromptPair,
  controls: GenerateDeckOptions,
): Promise<LlmCompletion> {
  abortIfRequested(controls.requestSignal)
  if (controls.timeoutSignal.aborted) throw timeoutError()

  const effort = reasoningEffortFor(ready.info)
  const options: LlmGenerateOptions = {
    provider: ready.route.provider,
    model: ready.route.model,
    system: prompts.system,
    messages: [{
      role: 'user',
      content: [{ type: 'text', text: prompts.user }],
    }],
    maxTokens: GENERATE_MAX_TOKENS,
    temperature: GENERATE_TEMPERATURE,
    sessionId: controls.sessionId,
    purpose: GENERATE_PURPOSE,
    signal: controls.callSignal,
    ...(effort ? { reasoningEffort: effort } : {}),
  }

  let stream: AsyncIterable<LlmStreamChunk>
  try {
    stream = ready.llm.stream(options)
  } catch (error) {
    if (controls.requestSignal.aborted) throw cancelledError()
    if (controls.timeoutSignal.aborted) throw timeoutError()
    throw generateErrorFromUnknown(error, ready.route)
  }
  return consumeLlmStream(stream, {
    requestSignal: controls.requestSignal,
    timeoutSignal: controls.timeoutSignal,
    route: ready.route,
  })
}

function toGenerationUsage(usage: LlmTokenUsage): GenerationUsage {
  const inputTokens = Math.max(0, Math.trunc(usage.inputTokens ?? 0))
  const outputTokens = Math.max(0, Math.trunc(usage.outputTokens ?? 0))
  return {
    inputTokens,
    outputTokens,
    ...(typeof usage.totalTokens === 'number'
      ? { totalTokens: Math.max(0, Math.trunc(usage.totalTokens)) }
      : {}),
  }
}

function combineUsage(left: LlmTokenUsage | undefined, right: LlmTokenUsage | undefined): LlmTokenUsage | undefined {
  if (!left) return right
  if (!right) return left
  return {
    inputTokens: (left.inputTokens ?? 0) + (right.inputTokens ?? 0),
    outputTokens: (left.outputTokens ?? 0) + (right.outputTokens ?? 0),
    totalTokens: (left.totalTokens ?? (left.inputTokens ?? 0) + (left.outputTokens ?? 0))
      + (right.totalTokens ?? (right.inputTokens ?? 0) + (right.outputTokens ?? 0)),
  }
}

function summarizeErrors(errors: readonly string[]): string {
  const joined = errors.slice(0, 6).join('；')
  return joined.length > 500 ? `${joined.slice(0, 499)}…` : joined
}

interface Deadline {
  timeoutSignal: AbortSignal
  dispose(): void
}

function createDeadline(timeoutMs: number): Deadline {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref()
  return {
    timeoutSignal: controller.signal,
    dispose() {
      clearTimeout(timer)
    },
  }
}

function abortIfRequested(signal: AbortSignal): void {
  if (signal.aborted) throw cancelledError()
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

interface Waiter {
  resolve(): void
  reject(error: unknown): void
  signal: AbortSignal
  onAbort(): void
}

/** Serialize store read-modify-write phases so concurrent chapters keep both updates. */
class SaveQueue {
  #chain: Promise<unknown> = Promise.resolve()

  run<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#chain.then(operation, operation)
    this.#chain = result.then(() => undefined, () => undefined)
    return result
  }
}

/** Tiny FIFO semaphore with abort-aware waiters. */
class Semaphore {
  readonly #limit: number
  #active = 0
  readonly #waiters: Waiter[] = []

  constructor(limit: number) {
    this.#limit = Math.max(1, limit)
  }

  async acquire(signal: AbortSignal): Promise<void> {
    abortIfRequested(signal)
    if (this.#active < this.#limit) {
      this.#active++
      return
    }
    await new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        resolve,
        reject,
        signal,
        onAbort: () => {
          const index = this.#waiters.indexOf(waiter)
          if (index >= 0) this.#waiters.splice(index, 1)
          reject(cancelledError())
        },
      }
      signal.addEventListener('abort', waiter.onAbort, { once: true })
      this.#waiters.push(waiter)
    })
  }

  release(): void {
    const next = this.#waiters.shift()
    if (next) {
      next.signal.removeEventListener('abort', next.onAbort)
      next.resolve()
      return
    }
    this.#active = Math.max(0, this.#active - 1)
  }
}
