/**
 * Per-book reading position in `localStorage`.
 *
 * The stored shape is the shared `ProgressState`; everything read back is
 * validated field by field, so a corrupt or hand-edited value degrades to "no
 * progress" instead of breaking the reader.
 */
import type { ProgressState, ReadingProgress } from '../shared/types.ts'

export const PROGRESS_STORAGE_KEY = 'pdf2card.progress.v1'

export type ReadingMode = ReadingProgress['mode']

export interface ReadingPosition {
  chapterIndex: number
  cardIndex: number
  mode: ReadingMode
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonNegativeInteger(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const integer = Math.floor(value)
  return integer >= 0 ? integer : undefined
}

function parseState(raw: string | null): ProgressState {
  if (raw === null || raw.trim() === '') return { books: {} }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { books: {} }
  }
  if (!isRecord(value) || !isRecord(value.books)) return { books: {} }

  const books: Record<string, ReadingProgress> = {}
  for (const [bookId, entry] of Object.entries(value.books)) {
    if (!isRecord(entry)) continue
    const chapterIndex = nonNegativeInteger(entry.chapterIndex)
    const cardIndex = nonNegativeInteger(entry.cardIndex)
    const mode: ReadingMode | undefined = entry.mode === 'cards'
      ? 'cards'
      : entry.mode === 'original' ? 'original' : undefined
    const updatedAt = typeof entry.updatedAt === 'string' ? entry.updatedAt : undefined
    if (chapterIndex === undefined || cardIndex === undefined || mode === undefined || updatedAt === undefined) {
      continue
    }
    books[bookId] = { bookId, chapterIndex, cardIndex, mode, updatedAt }
  }

  const lastBookId = typeof value.lastBookId === 'string' ? value.lastBookId : undefined
  return lastBookId === undefined ? { books } : { lastBookId, books }
}

/** Read the whole progress store, tolerating missing/unavailable storage. */
export function readProgressState(): ProgressState {
  try {
    if (typeof localStorage === 'undefined') return { books: {} }
    return parseState(localStorage.getItem(PROGRESS_STORAGE_KEY))
  } catch {
    return { books: {} }
  }
}

/** The saved position for one book, if any. */
export function readBookProgress(bookId: string): ReadingProgress | undefined {
  return readProgressState().books[bookId]
}

/** Save one book's position and make it the book the shelf reopens. */
export function saveReadingProgress(bookId: string, position: ReadingPosition): void {
  if (typeof localStorage === 'undefined') return
  const state = readProgressState()
  state.books[bookId] = {
    bookId,
    chapterIndex: position.chapterIndex,
    cardIndex: position.cardIndex,
    mode: position.mode,
    updatedAt: new Date().toISOString(),
  }
  state.lastBookId = bookId
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be full or disabled; reading must still work.
  }
}

/** Drop a deleted book's saved position (and the resume pointer if it named it). */
export function forgetReadingProgress(bookId: string): void {
  if (typeof localStorage === 'undefined') return
  const state = readProgressState()
  delete state.books[bookId]
  if (state.lastBookId === bookId) delete state.lastBookId
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be unavailable; deletion of the book itself already succeeded.
  }
}
