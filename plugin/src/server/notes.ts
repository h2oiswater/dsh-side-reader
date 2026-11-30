/**
 * Host-side study records for "用自己的话说一遍".
 *
 * Each saved round is durable JSON under `$DSH_HOME/pdf2card/notes/<bookId>.json`
 * so notes survive browser storage clearing and are available to the evaluator
 * on a later visit. Writes go through the same temp-file + rename helper as the
 * book store, and this store serializes its own read-modify-write operations.
 *
 * The browser still owns the unsaved draft textarea value; only submitted
 * rounds and their model reviews live here.
 */

import { randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  AppendNoteRequest,
  BookNotes,
  CardNoteRecord,
  NoteAttempt,
  NoteAttemptResponse,
  NoteEvaluation,
} from '../shared/types.ts'
import { Pdf2CardError } from './errors.ts'
import { isValidBookId, writeFileAtomic } from './store.ts'

/** One file per book; versioned so a future shape can migrate instead of guess. */
const NOTES_FILE_VERSION = 1
/** A single answer longer than this is almost certainly a paste accident. */
export const MAX_ANSWER_CHARS = 8_000
/** Shorter answers cannot be meaningfully evaluated. */
export const MIN_ANSWER_CHARS = 10
/** Keep a card's history bounded; the oldest round is dropped first. */
export const MAX_ATTEMPTS_PER_CARD = 30

interface NotesFile {
  version: typeof NOTES_FILE_VERSION
  bookId: string
  cards: Record<string, CardNoteRecord>
}

function emptyNotes(bookId: string): BookNotes {
  return { bookId, cards: {} }
}

/** Stable key for one card in one chapter. */
export function cardNoteKey(chapterIndex: number, cardId: string): string {
  return `${chapterIndex}:${cardId}`
}

/** Validate an untrusted `/notes` append body. */
export function validateAppendNoteRequest(payload: unknown): AppendNoteRequest {
  if (!isRecord(payload)) {
    throw new Pdf2CardError(400, 'invalid-request', 'Expected a JSON body with bookId, chapterIndex, cardId, answer.')
  }
  const bookId = typeof payload.bookId === 'string' ? payload.bookId : ''
  if (!isValidBookId(bookId)) throw new Pdf2CardError(400, 'invalid-request', 'Not a valid book id.')
  const chapterIndex = payload.chapterIndex
  if (typeof chapterIndex !== 'number' || !Number.isInteger(chapterIndex) || chapterIndex < 0) {
    throw new Pdf2CardError(400, 'chapter-out-of-range', 'chapterIndex must be a non-negative integer.')
  }
  if (typeof payload.cardId !== 'string' || payload.cardId.trim() === '') {
    throw new Pdf2CardError(400, 'invalid-request', 'cardId must be a non-empty string.')
  }
  if (typeof payload.answer !== 'string') {
    throw new Pdf2CardError(400, 'invalid-request', 'answer must be a string.')
  }
  return {
    bookId,
    chapterIndex,
    cardId: payload.cardId.trim(),
    answer: payload.answer,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function corrupt(bookId: string): Pdf2CardError {
  return new Pdf2CardError(
    500,
    'notes-corrupt',
    `Study notes for book ${bookId} are unreadable. Move or delete ~/.dsh/pdf2card/notes/${bookId}.json before retrying.`,
  )
}

function readAttempt(value: unknown): NoteAttempt | null {
  if (!isRecord(value)) return null
  if (typeof value.id !== 'string' || typeof value.answer !== 'string' || typeof value.createdAt !== 'string') {
    return null
  }
  const attempt: NoteAttempt = { id: value.id, answer: value.answer, createdAt: value.createdAt }
  if (isRecord(value.evaluation)) {
    const evaluation = readEvaluation(value.evaluation)
    if (evaluation !== null) attempt.evaluation = evaluation
  }
  return attempt
}

function readEvaluation(value: Record<string, unknown>): NoteEvaluation | null {
  if (value.verdict !== 'accurate' && value.verdict !== 'partial' && value.verdict !== 'off') return null
  if (typeof value.score !== 'number' || !Number.isFinite(value.score)) return null
  if (typeof value.summary !== 'string' || typeof value.suggestion !== 'string') return null
  if (typeof value.model !== 'string' || typeof value.evaluatedAt !== 'string') return null
  if (!Array.isArray(value.strengths) || !value.strengths.every(item => typeof item === 'string')) return null
  if (!Array.isArray(value.missing) || !value.missing.every(item => typeof item === 'string')) return null
  if (!Array.isArray(value.deviations)) return null
  const deviations = []
  for (const item of value.deviations) {
    if (!isRecord(item) || typeof item.claim !== 'string' || typeof item.correction !== 'string') return null
    deviations.push({
      claim: item.claim,
      correction: item.correction,
      ...(typeof item.source === 'string' && item.source.trim() !== '' ? { source: item.source } : {}),
    })
  }
  return {
    verdict: value.verdict,
    score: Math.max(0, Math.min(100, Math.round(value.score))),
    summary: value.summary,
    strengths: [...value.strengths],
    deviations,
    missing: [...value.missing],
    suggestion: value.suggestion,
    model: value.model,
    evaluatedAt: value.evaluatedAt,
  }
}

function readCardNote(value: unknown, key: string, chapterIndex: number, cardId: string): CardNoteRecord | null {
  if (!isRecord(value)) return null
  if (value.chapterIndex !== chapterIndex || value.cardId !== cardId) return null
  if (key !== cardNoteKey(chapterIndex, cardId)) return null
  if (!Array.isArray(value.attempts)) return null
  const attempts: NoteAttempt[] = []
  for (const entry of value.attempts) {
    const attempt = readAttempt(entry)
    if (attempt === null) return null
    attempts.push(attempt)
  }
  return { chapterIndex, cardId, attempts }
}

function readNotesFile(value: unknown, bookId: string): BookNotes {
  if (!isRecord(value) || value.version !== NOTES_FILE_VERSION || value.bookId !== bookId || !isRecord(value.cards)) {
    throw corrupt(bookId)
  }
  const cards: Record<string, CardNoteRecord> = {}
  for (const [key, raw] of Object.entries(value.cards)) {
    if (!isRecord(raw)) throw corrupt(bookId)
    const chapterIndex = raw.chapterIndex
    const cardId = raw.cardId
    if (typeof chapterIndex !== 'number' || !Number.isInteger(chapterIndex) || chapterIndex < 0) throw corrupt(bookId)
    if (typeof cardId !== 'string' || cardId.length === 0) throw corrupt(bookId)
    const card = readCardNote(raw, key, chapterIndex, cardId)
    if (card === null) throw corrupt(bookId)
    cards[key] = card
  }
  return { bookId, cards }
}

/** Serialized, atomic store for submitted rounds and their evaluations. */
export class NotesStore {
  readonly root: string
  readonly #dir: string
  #chain: Promise<unknown> = Promise.resolve()

  constructor(root: string) {
    this.root = root
    this.#dir = join(root, 'notes')
  }

  /** Every saved card for one book; a missing file is an empty record. */
  get(bookId: string): Promise<BookNotes> {
    return this.#serialize(() => this.#read(bookId))
  }

  /** Append one round, dropping the oldest when the card history is full. */
  append(request: AppendNoteRequest): Promise<NoteAttemptResponse> {
    return this.#serialize(async () => {
      const answer = request.answer.trim()
      if (answer.length < MIN_ANSWER_CHARS) {
        throw new Pdf2CardError(
          400,
          'note-too-short',
          `Write at least ${MIN_ANSWER_CHARS} characters before asking for a review.`,
        )
      }
      if (answer.length > MAX_ANSWER_CHARS) {
        throw new Pdf2CardError(413, 'note-too-long', `Keep one attempt under ${MAX_ANSWER_CHARS} characters.`)
      }
      const notes = await this.#read(request.bookId)
      const key = cardNoteKey(request.chapterIndex, request.cardId)
      const current = notes.cards[key] ?? {
        chapterIndex: request.chapterIndex,
        cardId: request.cardId,
        attempts: [],
      }
      const attempt: NoteAttempt = {
        id: randomUUID(),
        answer,
        createdAt: new Date().toISOString(),
      }
      const attempts = [...current.attempts, attempt]
      if (attempts.length > MAX_ATTEMPTS_PER_CARD) attempts.splice(0, attempts.length - MAX_ATTEMPTS_PER_CARD)
      const next: BookNotes = {
        ...notes,
        cards: { ...notes.cards, [key]: { ...current, attempts } },
      }
      await this.#write(next)
      return { notes: next, attempt }
    })
  }

  /** Attach or replace the evaluation for one saved round. */
  setEvaluation(
    bookId: string,
    chapterIndex: number,
    cardId: string,
    attemptId: string,
    evaluation: NoteEvaluation,
  ): Promise<NoteAttemptResponse> {
    return this.#serialize(async () => {
      const notes = await this.#read(bookId)
      const key = cardNoteKey(chapterIndex, cardId)
      const card = notes.cards[key]
      const attempt = card?.attempts.find(entry => entry.id === attemptId)
      if (card === undefined || attempt === undefined) {
        throw new Pdf2CardError(404, 'attempt-not-found', 'This saved attempt no longer exists.')
      }
      const updated: NoteAttempt = { ...attempt, evaluation }
      const attempts = card.attempts.map(entry => (entry.id === attemptId ? updated : entry))
      const next: BookNotes = {
        ...notes,
        cards: { ...notes.cards, [key]: { ...card, attempts } },
      }
      await this.#write(next)
      return { notes: next, attempt: updated }
    })
  }

  /** Remove one book's records when the book is deleted. */
  deleteBook(bookId: string): Promise<void> {
    return this.#serialize(async () => {
      await rm(this.#path(bookId), { force: true })
    })
  }

  async #read(bookId: string): Promise<BookNotes> {
    let raw: string
    try {
      raw = await readFile(this.#path(bookId), 'utf8')
    } catch (error) {
      if (isNotFound(error)) return emptyNotes(bookId)
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw corrupt(bookId)
    }
    return readNotesFile(parsed, bookId)
  }

  async #write(notes: BookNotes): Promise<void> {
    const file: NotesFile = {
      version: NOTES_FILE_VERSION,
      bookId: notes.bookId,
      cards: notes.cards,
    }
    await writeFileAtomic(this.#path(notes.bookId), JSON.stringify(file))
  }

  #path(bookId: string): string {
    return join(this.#dir, `${bookId}.json`)
  }

  #serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#chain.then(operation, operation)
    this.#chain = result.then(() => undefined, () => undefined)
    return result
  }
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}
