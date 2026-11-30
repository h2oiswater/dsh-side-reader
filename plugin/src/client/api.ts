/**
 * Same-origin HTTP face of the host parser/store.
 *
 * Every URL is built against `document.baseURI` so the plugin works behind a
 * prefix and in the desktop shell alike. Import streams the PDF bytes as the
 * raw request body; the file name travels URI-encoded in a header because the
 * host must not have to parse multipart.
 */
import type {
  ApiError,
  BookDetail,
  BookResponse,
  BookSummary,
  BooksResponse,
  AppendNoteRequest,
  BookNotes,
  EvaluateNoteRequest,
  GenerateCardsRequest,
  GenerationJob,
  GenerationJobResponse,
  GenerationJobsResponse,
  ImportResponse,
  NoteAttemptResponse,
  NotesResponse,
  StatsDeltaRequest,
  StatsResponse,
  StudyStats,
} from '../shared/types.ts'

const API_ROOT = 'api/pdf2card/'

/** A non-2xx answer from the plugin's own routes, with the wire code kept. */
export class Pdf2cardApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.name = 'Pdf2cardApiError'
    this.code = code
    this.status = status
  }
}

/** The operations the UI needs; the preview supplies an in-memory mock. */
export interface Api {
  listBooks(signal?: AbortSignal): Promise<BookSummary[]>
  importPdf(file: File, signal?: AbortSignal): Promise<BookSummary>
  getBook(id: string, signal?: AbortSignal): Promise<BookDetail>
  deleteBook(id: string, signal?: AbortSignal): Promise<void>
  /** Start a background job; the host keeps it alive across chapter changes. */
  startGeneration(request: GenerateCardsRequest, signal?: AbortSignal): Promise<GenerationJob>
  /** Every known job, newest first; the reader polls this while a job runs. */
  listGenerationJobs(signal?: AbortSignal): Promise<GenerationJob[]>
  /** Ask the host to abort one running job. */
  cancelGeneration(jobId: string, signal?: AbortSignal): Promise<GenerationJob>
  /** Host-persisted study records for one book. */
  getNotes(bookId: string, signal?: AbortSignal): Promise<BookNotes>
  /** Save one "用自己的话说一遍" round; the answer is durable before review. */
  appendNote(request: AppendNoteRequest, signal?: AbortSignal): Promise<NoteAttemptResponse>
  /** Ask the host model to review one saved round. */
  evaluateNote(request: EvaluateNoteRequest, signal?: AbortSignal): Promise<NoteAttemptResponse>
  translateSelection(text: string, sessionId?: string, signal?: AbortSignal): Promise<string>
  /** Host-persisted per-day study statistics, zero-filled over the window. */
  getStats(windowDays?: number, signal?: AbortSignal): Promise<StudyStats>
  /** Submit one day's increment; safe to retry because the host dedupes books. */
  addStats(delta: StatsDeltaRequest, signal?: AbortSignal): Promise<StudyStats>
}

function endpoint(path: string): URL {
  return new URL(`${API_ROOT}${path}`, document.baseURI)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Turn any non-2xx response into an Error that says what actually failed. */
async function responseError(response: Response): Promise<Pdf2cardApiError> {
  const fallback = `请求失败（HTTP ${response.status}）`
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    return new Pdf2cardApiError(fallback, 'http-error', response.status)
  }
  const body: ApiError['error'] | undefined = isRecord(payload) && isRecord(payload.error)
    ? {
        code: typeof payload.error.code === 'string' ? payload.error.code : 'http-error',
        message: typeof payload.error.message === 'string' ? payload.error.message : fallback,
      }
    : undefined
  const message = body?.message.trim() ? body.message : fallback
  return new Pdf2cardApiError(message, body?.code ?? 'http-error', response.status)
}

async function readJson<T>(response: Response): Promise<T> {
  if (!response.ok) throw await responseError(response)
  try {
    return await response.json() as T
  } catch {
    throw new Pdf2cardApiError('响应不是有效的 JSON', 'invalid-json', response.status)
  }
}

/** `GET /api/pdf2card/books` */
export async function listBooks(signal?: AbortSignal): Promise<BookSummary[]> {
  const response = await fetch(endpoint('books'), { signal })
  const payload = await readJson<BooksResponse>(response)
  return payload.books
}

/** `POST /api/pdf2card/import` with the raw PDF body. */
export async function importPdf(file: File, signal?: AbortSignal): Promise<BookSummary> {
  const response = await fetch(endpoint('import'), {
    method: 'POST',
    headers: {
      'content-type': 'application/pdf',
      'x-pdf2card-filename': encodeURIComponent(file.name),
    },
    body: file,
    signal,
  })
  const payload = await readJson<ImportResponse>(response)
  return payload.book
}

/** `GET /api/pdf2card/book?id=…` */
export async function getBook(id: string, signal?: AbortSignal): Promise<BookDetail> {
  const url = endpoint('book')
  url.searchParams.set('id', id)
  const response = await fetch(url, { signal })
  const payload = await readJson<BookResponse>(response)
  return payload.book
}

/** `POST /api/pdf2card/delete` with `{ id }`; the shared channel allows no DELETE. */
export async function deleteBook(id: string, signal?: AbortSignal): Promise<void> {
  const response = await fetch(endpoint('delete'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id }),
    signal,
  })
  if (!response.ok) throw await responseError(response)
}

/**
 * `POST /api/pdf2card/generate` starts a background job and returns its first
 * snapshot (202). The model call continues on the host even if the reader is
 * unmounted; observe it through `listGenerationJobs`.
 */
export async function startGeneration(
  request: GenerateCardsRequest,
  signal?: AbortSignal,
): Promise<GenerationJob> {
  const response = await fetch(endpoint('generate'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })
  const payload = await readJson<unknown>(response)
  if (!isRecord(payload) || !isRecord(payload.job)) {
    // A pre-v0.3 host holds this route until the model finishes and answers
    // with `{book, meta}`. Say what to do instead of crashing on `payload.job`.
    throw new Pdf2cardApiError(
      '宿主仍在运行旧版 dsh side reader，请重启 DeepSeek Harness 后再生成。',
      'host-outdated',
      response.status,
    )
  }
  return payload.job as unknown as GenerationJob
}

/** `GET /api/pdf2card/generate/jobs` — the task drawer's source of truth. */
export async function listGenerationJobs(signal?: AbortSignal): Promise<GenerationJob[]> {
  const response = await fetch(endpoint('generate/jobs'), { signal })
  const payload = await readJson<GenerationJobsResponse>(response)
  return payload.jobs
}

/** `POST /api/pdf2card/generate/cancel` with `{ jobId }`. */
export async function cancelGeneration(
  jobId: string,
  signal?: AbortSignal,
): Promise<GenerationJob> {
  const response = await fetch(endpoint('generate/cancel'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jobId }),
    signal,
  })
  const payload = await readJson<GenerationJobResponse>(response)
  return payload.job
}

/** `GET /api/pdf2card/notes?bookId=…` */
export async function getNotes(bookId: string, signal?: AbortSignal): Promise<BookNotes> {
  const url = endpoint('notes')
  url.searchParams.set('bookId', bookId)
  const response = await fetch(url, { signal })
  const payload = await readJson<NotesResponse>(response)
  return payload.notes
}

/** `POST /api/pdf2card/notes` appends one saved round. */
export async function appendNote(
  request: AppendNoteRequest,
  signal?: AbortSignal,
): Promise<NoteAttemptResponse> {
  const response = await fetch(endpoint('notes'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })
  return readJson<NoteAttemptResponse>(response)
}

/** `POST /api/pdf2card/evaluate` reviews one saved round. */
export async function evaluateNote(
  request: EvaluateNoteRequest,
  signal?: AbortSignal,
): Promise<NoteAttemptResponse> {
  const response = await fetch(endpoint('evaluate'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })
  return readJson<NoteAttemptResponse>(response)
}

export async function prepareReaderWorkspace(): Promise<string> {
  const response = await fetch(endpoint('reader-workspace'), { method: 'POST' })
  const { path } = await readJson<{ path: string }>(response)
  return path
}

export async function translateSelection(text: string, sessionId?: string, signal?: AbortSignal): Promise<string> {
  const response = await fetch(endpoint('translate'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, sessionId }),
    signal,
  })
  const payload = await readJson<{ translation: string }>(response)
  return payload.translation
}

/** A host that has not loaded the v0.5 routes answers 404 for the whole path. */
const STATS_OUTDATED_MESSAGE = '宿主还没加载学习统计，请重启 DeepSeek Harness 后再试。'

function statsOutdatedHost(): Pdf2cardApiError {
  return new Pdf2cardApiError(STATS_OUTDATED_MESSAGE, 'host-outdated', 404)
}

/** `GET /api/pdf2card/stats?days=` */
export async function getStats(windowDays = 30, signal?: AbortSignal): Promise<StudyStats> {
  const url = endpoint('stats')
  url.searchParams.set('days', String(windowDays))
  const response = await fetch(url, { signal })
  if (response.status === 404) throw statsOutdatedHost()
  const payload = await readJson<StatsResponse>(response)
  return payload.stats
}

/**
 * `POST /api/pdf2card/stats` with one increment. `keepalive` lets the last
 * batch of a closing page still reach the host; the body is tiny JSON.
 */
export async function addStats(delta: StatsDeltaRequest, signal?: AbortSignal): Promise<StudyStats> {
  const response = await fetch(endpoint('stats'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(delta),
    keepalive: true,
    signal,
  })
  if (response.status === 404) throw statsOutdatedHost()
  const payload = await readJson<StatsResponse>(response)
  return payload.stats
}

/** Production implementation. The preview swaps this whole object out. */
export const httpApi: Api = {
  listBooks,
  importPdf,
  getBook,
  deleteBook,
  startGeneration,
  listGenerationJobs,
  cancelGeneration,
  getNotes,
  appendNote,
  evaluateNote,
  translateSelection,
  getStats,
  addStats,
}

/** Whether an Error came from an aborted request (never worth showing). */
export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException
    ? error.name === 'AbortError'
    : error instanceof Error && error.name === 'AbortError'
}

/** A user-facing message for anything thrown by the API layer. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message
  return '发生未知错误'
}
