/**
 * Browser-side incremental recorder for per-day study statistics.
 *
 * The reader ticks reading seconds and marks cards locally; this recorder turns
 * those events into small `POST /stats` deltas and keeps the current day's
 * dedupe set in `localStorage`, so a page reload inside one day cannot count a
 * card twice. Deltas are merged before submission and merged back if the host
 * rejects them, so a transient failure only delays the numbers.
 *
 * Persist-before-submit is deliberate: a crash between the write and the
 * request loses at most the unflushed delta, never double-counts a card.
 */
import type { StatsBookRef, StatsDeltaRequest } from '../shared/types.ts'
import { addDaysKey, dayKeyOf, isDayKey } from '../shared/stats.ts'

export const STATS_DEDUPE_KEY = 'pdf2card.stats.v1'

const DEDUPE_VERSION = 1

/** Where the recorder talks to the host; the caller supplies the real API call. */
export interface StatsRecorderDeps {
  /** Submit one delta; on failure pending must survive for a later retry. */
  submit: (delta: StatsDeltaRequest) => Promise<void>
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  now?: () => Date
}

export interface StatsRecorder {
  setActiveBook(book: StatsBookRef | null): void
  addReadingSeconds(seconds: number): void
  markCard(chapterIndex: number, cardId: string): void
  pending(): StatsDeltaRequest | null
  flush(): Promise<void>
}

/** The dedupe set saved for one day, so the shape stays JSON-simple. */
interface DedupeState {
  version: typeof DEDUPE_VERSION
  day: string
  cards: string[]
  books: StatsBookRef[]
}

/** One day's not-yet-submitted increments. */
interface PendingDay {
  day: string
  seconds: number
  cards: number
  books: StatsBookRef[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined
    return localStorage
  } catch {
    // Storage can be disabled or throw on access in a sandboxed page.
    return undefined
  }
}

function readDedupe(storage: Pick<Storage, 'getItem'> | undefined, day: string): DedupeState {
  const empty: DedupeState = { version: DEDUPE_VERSION, day, cards: [], books: [] }
  if (storage === undefined) return empty
  let raw: string | null
  try {
    raw = storage.getItem(STATS_DEDUPE_KEY)
  } catch {
    return empty
  }
  if (raw === null || raw.trim() === '') return empty
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return empty
  }
  if (!isRecord(value) || value.version !== DEDUPE_VERSION) return empty
  if (typeof value.day !== 'string' || !isDayKey(value.day) || value.day !== day) return empty
  if (!Array.isArray(value.cards) || !value.cards.every(card => typeof card === 'string')) return empty
  if (!Array.isArray(value.books)) return empty
  const books: StatsBookRef[] = []
  for (const entry of value.books) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.title !== 'string') return empty
    if (entry.id === '') return empty
    books.push({ id: entry.id, title: entry.title })
  }
  return { version: DEDUPE_VERSION, day, cards: [...value.cards], books }
}

/** Stable key for one card in one chapter of one book. */
function cardKey(bookId: string, chapterIndex: number, cardId: string): string {
  return `${bookId}:${chapterIndex}:${cardId}`
}

function toSeconds(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  const rounded = Math.round(value)
  return rounded > 0 ? rounded : 0
}

function mergeBooks(current: readonly StatsBookRef[], incoming: readonly StatsBookRef[]): StatsBookRef[] {
  const books = current.map(book => ({ ...book }))
  const index = new Map<string, number>()
  books.forEach((book, position) => { index.set(book.id, position) })
  for (const book of incoming) {
    const position = index.get(book.id)
    if (position === undefined) {
      index.set(book.id, books.length)
      books.push({ ...book })
    } else {
      books[position] = { ...book }
    }
  }
  return books
}

/** Build the wire delta from one accumulator, omitting empty fields. */
function deltaOf(pending: PendingDay): StatsDeltaRequest {
  return {
    day: pending.day,
    ...(pending.seconds > 0 ? { seconds: pending.seconds } : {}),
    ...(pending.cards > 0 ? { cards: pending.cards } : {}),
    ...(pending.books.length > 0 ? { books: pending.books.map(book => ({ ...book })) } : {}),
  }
}

function isEmptyDelta(delta: StatsDeltaRequest): boolean {
  return (delta.seconds ?? 0) === 0 && (delta.cards ?? 0) === 0 && (delta.books?.length ?? 0) === 0
}

/** Create a recorder bound to one caller-supplied submit function. */
export function createStatsRecorder(deps: StatsRecorderDeps): StatsRecorder {
  const storage = deps.storage ?? defaultStorage()
  const now = deps.now ?? (() => new Date())

  let activeBook: StatsBookRef | null = null
  let day = dayKeyOf(now())
  // Adopt the persisted dedupe set for this same day so a reload cannot recount
  // a card that was already submitted. Books are not restored: re-opening the
  // book is an event of its own and is idempotent on the host anyway.
  let seenCards = new Set(readDedupe(storage, day).cards)
  let pendingDay: PendingDay | null = null
  /** Deltas from an earlier day that still need to reach the host. */
  const deferred: StatsDeltaRequest[] = []
  let chain: Promise<void> = Promise.resolve()

  /** Adopt today's persisted dedupe set, resetting when the calendar day moved. */
  function syncDay(): string {
    const today = dayKeyOf(now())
    if (today === day) return day
    // The previous day's unsubmitted numbers still deserve to be sent.
    if (pendingDay !== null && !isEmptyDelta(deltaOf(pendingDay))) deferred.push(deltaOf(pendingDay))
    pendingDay = null
    const restored = readDedupe(storage, today)
    seenCards = new Set(restored.cards)
    day = today
    const resumed = pendingDayFor(today)
    for (const book of restored.books) registerBook(resumed, book)
    if (activeBook !== null) registerBook(resumed, activeBook)
    return day
  }

  function pendingDayFor(today: string): PendingDay {
    if (pendingDay === null || pendingDay.day !== today) {
      pendingDay = { day: today, seconds: 0, cards: 0, books: [] }
    }
    return pendingDay
  }

  function registerBook(pending: PendingDay, book: StatsBookRef): void {
    const position = pending.books.findIndex(entry => entry.id === book.id)
    if (position === -1) {
      pending.books.push({ id: book.id, title: book.title })
    } else {
      pending.books[position] = { id: book.id, title: book.title }
    }
  }

  /** Persist the current day's dedupe set; a storage failure is not fatal. */
  function persistDedupe(): void {
    if (storage === undefined) return
    const state: DedupeState = {
      version: DEDUPE_VERSION,
      day,
      cards: [...seenCards],
      books: (pendingDay?.day === day ? pendingDay.books : []).map(book => ({ ...book })),
    }
    try {
      storage.setItem(STATS_DEDUPE_KEY, JSON.stringify(state))
    } catch {
      // Quota or private mode: the in-memory set still protects this session.
    }
  }

  /** Merge one submission's numbers back into the accumulator on failure. */
  function mergeBack(delta: StatsDeltaRequest): void {
    const today = dayKeyOf(now())
    if (delta.day !== today) {
      deferred.unshift(delta)
      return
    }
    const pending = pendingDayFor(today)
    pending.seconds += delta.seconds ?? 0
    pending.cards += delta.cards ?? 0
    pending.books = mergeBooks(pending.books, delta.books ?? [])
  }

  async function runFlush(): Promise<void> {
    syncDay()
    for (let next = deferred[0]; next !== undefined; next = deferred[0]) {
      // The host only accepts its own today and the prior two days; a delta that
      // fell further behind than that would be rejected forever, so drop it.
      if (addDaysKey(next.day, 2) < day) {
        deferred.shift()
        continue
      }
      persistDedupe()
      await deps.submit(next)
      deferred.shift()
    }
    const pending = pendingDay
    if (pending === null) return
    const delta = deltaOf(pending)
    if (isEmptyDelta(delta)) {
      pendingDay = null
      return
    }
    pendingDay = null
    persistDedupe()
    try {
      await deps.submit(delta)
    } catch (error) {
      mergeBack(delta)
      throw error
    }
  }

  // A failed flush must not poison later retries, so both settle paths advance.
  function enqueue(operation: () => Promise<void>): Promise<void> {
    const run = chain.then(operation, operation)
    chain = run.then(() => undefined, () => undefined)
    return run
  }

  return {
    setActiveBook(book) {
      activeBook = book === null ? null : { id: book.id, title: book.title }
      syncDay()
      if (activeBook !== null) registerBook(pendingDayFor(day), activeBook)
    },

    addReadingSeconds(seconds) {
      const value = toSeconds(seconds)
      if (value === 0) return
      syncDay()
      if (activeBook === null) return
      const pending = pendingDayFor(day)
      pending.seconds += value
      registerBook(pending, activeBook)
    },

    markCard(chapterIndex, cardId) {
      if (activeBook === null) return
      if (!Number.isInteger(chapterIndex) || chapterIndex < 0) return
      if (typeof cardId !== 'string' || cardId.trim() === '') return
      syncDay()
      const pending = pendingDayFor(day)
      registerBook(pending, activeBook)
      const key = cardKey(activeBook.id, chapterIndex, cardId)
      if (seenCards.has(key)) return
      seenCards.add(key)
      pending.cards += 1
    },

    pending() {
      syncDay()
      // Deferred earlier-day deltas are internal flush work; the public pending
      // view is always the current day, as `StatsDeltaRequest.day` promises.
      if (pendingDay === null) return null
      const delta = deltaOf(pendingDay)
      return isEmptyDelta(delta) ? null : delta
    },

    flush() {
      return enqueue(runFlush)
    },
  }
}
