/**
 * Background rich-card generation jobs.
 *
 * The Fetch route starts a job and returns immediately; the model call keeps
 * running in the host even when the reader changes chapter, closes the tab, or
 * goes back to the shelf. `GET /generate/jobs` is the observation surface the
 * reader polls, and `POST /generate/cancel` aborts one job.
 *
 * Jobs live in host memory only. A DSH restart therefore drops in-flight work
 * (the model stream is owned by this process); finished cards are already in
 * the book store and survive. Keeping the job table in memory also means job
 * ids never become a second on-disk source of truth.
 */

import { randomUUID } from 'node:crypto'
import type {
  BookDetail,
  GenerateCardsRequest,
  GenerationJob,
  GenerationJobError,
  GenerationJobStatus,
  GenerationMeta,
} from '../shared/types.ts'
import { messageOf, Pdf2CardError } from './errors.ts'
import { GenerateError, validateGenerateRequest, type CardGenerator } from './generate.ts'
import { isValidBookId } from './store.ts'

/** How long finished jobs stay visible for the task drawer. */
const KEEP_FINISHED_MS = 2 * 60 * 60 * 1000
/** Hard cap on the in-memory job table, oldest finished jobs go first. */
const MAX_JOBS = 40

/** The store surface jobs need to label a job before it starts. */
export interface JobStore {
  get(id: string): Promise<BookDetail | null>
}

export interface GenerationJobDeps {
  generate: Pick<CardGenerator, 'generate'>
  store: JobStore
  logger?: { info(message: string): void; warn?(message: string): void }
  now?: () => number
}

interface JobRecord {
  id: string
  request: GenerateCardsRequest
  bookId: string
  bookTitle: string
  chapterIndex: number
  chapterNum: number | null
  chapterTitle: string
  status: GenerationJobStatus
  startedAt: number
  finishedAt?: number
  cancelling: boolean
  controller: AbortController
  meta?: GenerationMeta
  error?: GenerationJobError
  chapterCardCount?: number
  bookCardCount?: number
}

function jobKey(bookId: string, chapterIndex: number): string {
  return `${bookId}:${chapterIndex}`
}

function isCancellation(error: unknown): boolean {
  return error instanceof Pdf2CardError && error.code === 'cancelled'
}

function toJobError(error: unknown): GenerationJobError {
  if (error instanceof Pdf2CardError) {
    return {
      code: error.code,
      message: error.message,
      status: error.status,
    }
  }
  return { code: 'internal', message: messageOf(error), status: 500 }
}

/**
 * Owns the lifecycle of background generation jobs. One job per book/chapter
 * may run at once; starting the same chapter again reuses that running job so
 * a second click or a second reader tab never launches a duplicate model call.
 */
export class GenerationJobManager {
  readonly #deps: GenerationJobDeps
  readonly #now: () => number
  readonly #jobs = new Map<string, JobRecord>()
  /** Active key -> job id, for duplicate-start detection. */
  readonly #active = new Map<string, string>()
  /** Keys whose book metadata is still loading; a duplicate start gets 409. */
  readonly #starting = new Set<string>()

  constructor(deps: GenerationJobDeps) {
    this.#deps = deps
    this.#now = deps.now ?? (() => Date.now())
  }

  /**
   * Validate the request, load the chapter label, then start the job. Errors
   * that happen before a job exists (bad id, unknown book/chapter) are thrown
   * synchronously to the route and keep their HTTP status.
   */
  async start(payload: unknown): Promise<GenerationJob> {
    const request = validateGenerateRequest(payload)
    this.#prune()

    const key = jobKey(request.bookId, request.chapterIndex)
    const runningId = this.#active.get(key)
    if (runningId !== undefined) {
      const running = this.#jobs.get(runningId)
      if (running !== undefined) {
        this.#deps.logger?.info(`[pdf2card] generate ${key} already running as ${running.id}`)
        return this.#snapshot(running)
      }
      this.#active.delete(key)
    }
    if (this.#starting.has(key)) {
      throw new GenerateError(
        409,
        'already-running',
        'This chapter is already being generated. Wait for the running job to finish.',
      )
    }

    this.#starting.add(key)
    try {
      const book = await this.#deps.store.get(request.bookId)
      if (book === null) {
        throw new GenerateError(404, 'book-not-found', 'No imported book has that id.')
      }
      const chapter = book.chapters[request.chapterIndex]
      if (chapter === undefined) {
        const range = book.chapters.length === 0
          ? 'this book has no chapters'
          : `valid indexes are 0–${book.chapters.length - 1}`
        throw new GenerateError(
          400,
          'chapter-out-of-range',
          `Chapter index ${request.chapterIndex} is outside this book (${range}).`,
        )
      }

      const record: JobRecord = {
        id: randomUUID(),
        request,
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: request.chapterIndex,
        chapterNum: chapter.num,
        chapterTitle: chapter.title,
        status: 'running',
        startedAt: this.#now(),
        cancelling: false,
        controller: new AbortController(),
      }
      this.#jobs.set(record.id, record)
      this.#active.set(key, record.id)
      this.#deps.logger?.info(
        `[pdf2card] generate ${record.bookId}:${record.chapterIndex} started as ${record.id}`,
      )
      void this.#run(record, key)
      return this.#snapshot(record)
    } finally {
      this.#starting.delete(key)
    }
  }

  /** Every observable job, newest first; optionally narrowed to one book. */
  list(bookId?: string): GenerationJob[] {
    if (bookId !== undefined && !isValidBookId(bookId)) {
      throw new Pdf2CardError(400, 'invalid-id', 'Not a valid book id.')
    }
    this.#prune()
    const records = [...this.#jobs.values()]
      .filter(record => bookId === undefined || record.bookId === bookId)
      .sort((left, right) => right.startedAt - left.startedAt)
    return records.map(record => this.#snapshot(record))
  }

  /**
   * Request cancellation. The generator owns the abort signal, so the status
   * becomes `cancelled` when its promise settles; until then the snapshot
   * carries `cancelling: true` so the UI can disable the button.
   */
  cancel(jobId: string): GenerationJob {
    const record = this.#jobs.get(jobId)
    if (record === undefined) {
      throw new Pdf2CardError(404, 'job-not-found', 'No generation job with that id.')
    }
    if (record.status === 'running' && !record.cancelling) {
      record.cancelling = true
      record.controller.abort()
      this.#deps.logger?.info(`[pdf2card] generate ${record.id} cancel requested`)
    }
    return this.#snapshot(record)
  }

  async #run(record: JobRecord, key: string): Promise<void> {
    try {
      const response = await this.#deps.generate.generate(record.request, record.controller.signal)
      // The generator checks the abort signal before persisting, so a settled
      // success here means the deck was written. Record its counts so the
      // client can refresh the shelf without refetching the whole book.
      record.status = 'success'
      record.meta = response.meta
      record.bookCardCount = response.book.cardCount
      record.chapterCardCount = response.book.chapters[record.chapterIndex]?.cards.length
      this.#deps.logger?.info(
        `[pdf2card] generate ${record.bookId}:${record.chapterIndex} succeeded in ${response.meta.elapsedMs}ms`,
      )
    } catch (error) {
      if (record.cancelling || isCancellation(error)) {
        record.status = 'cancelled'
        this.#deps.logger?.info(`[pdf2card] generate ${record.bookId}:${record.chapterIndex} cancelled`)
      } else {
        record.status = 'error'
        record.error = toJobError(error)
        this.#deps.logger?.warn?.(
          `[pdf2card] generate ${record.bookId}:${record.chapterIndex} failed: ${record.error.code}`,
        )
      }
    } finally {
      record.cancelling = false
      record.finishedAt = this.#now()
      if (this.#active.get(key) === record.id) this.#active.delete(key)
      this.#prune()
    }
  }

  #snapshot(record: JobRecord): GenerationJob {
    const finishedAt = record.finishedAt ?? (record.status === 'running' ? undefined : this.#now())
    return {
      id: record.id,
      bookId: record.bookId,
      bookTitle: record.bookTitle,
      chapterIndex: record.chapterIndex,
      chapterNum: record.chapterNum,
      chapterTitle: record.chapterTitle,
      status: record.status,
      startedAt: new Date(record.startedAt).toISOString(),
      ...(finishedAt === undefined ? {} : { finishedAt: new Date(finishedAt).toISOString() }),
      elapsedMs: Math.max(0, (finishedAt ?? this.#now()) - record.startedAt),
      cancelling: record.cancelling,
      ...(record.meta === undefined ? {} : { meta: record.meta }),
      ...(record.error === undefined ? {} : { error: record.error }),
      ...(record.chapterCardCount === undefined ? {} : { chapterCardCount: record.chapterCardCount }),
      ...(record.bookCardCount === undefined ? {} : { bookCardCount: record.bookCardCount }),
    }
  }

  /** Drop old finished rows; never drop a running job. */
  #prune(): void {
    const cutoff = this.#now() - KEEP_FINISHED_MS
    for (const [id, record] of this.#jobs) {
      if (record.status !== 'running' && (record.finishedAt ?? 0) < cutoff) {
        this.#jobs.delete(id)
      }
    }
    if (this.#jobs.size <= MAX_JOBS) return
    const finished = [...this.#jobs.values()]
      .filter(record => record.status !== 'running')
      .sort((left, right) => (left.finishedAt ?? 0) - (right.finishedAt ?? 0))
    for (const record of finished) {
      if (this.#jobs.size <= MAX_JOBS) break
      this.#jobs.delete(record.id)
    }
  }
}
