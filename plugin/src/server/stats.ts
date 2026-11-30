/**
 * Per-day study statistics persisted under `$DSH_HOME/pdf2card/stats.json`.
 *
 * The browser owns the ticking clock and the card dedupe set; the host only
 * aggregates already-counted increments, so a cleared profile loses at most the
 * current day's pending batch. The file is one role-based map (`days`) with a
 * fixed version, written atomically and read-modify-write serialized, so two
 * open reader tabs cannot overwrite each other's window.
 *
 * A missing file is empty statistics; an unreadable one is a hard error rather
 * than silent data loss.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DayStats, StatsBookRef, StatsDeltaRequest, StudyStats } from '../shared/types.ts'
import { addDaysKey, buildDayWindow, computeStreak, dayKeyOf, isDayKey, summarizeDays, STATS_WINDOW_DAYS } from '../shared/stats.ts'
import { Pdf2CardError } from './errors.ts'
import { writeFileAtomic } from './store.ts'

const STATS_FILE_VERSION = 1

/** Trim history older than this on every write; enough for a year of streaks. */
export const STATS_RETENTION_DAYS = 400
/** A single submission cannot claim more than six hours of reading. */
export const MAX_STATS_SECONDS_PER_REQUEST = 21_600
export const MAX_STATS_CARDS_PER_REQUEST = 500
export const MAX_STATS_BOOKS_PER_REQUEST = 64
export const MIN_STATS_WINDOW_DAYS = 1
export const MAX_STATS_WINDOW_DAYS = 366

/** Longest accepted book id, matching the offsets the shelf generates. */
const MAX_BOOK_ID_CHARS = 128
/** Longest accepted title snapshot. */
const MAX_BOOK_TITLE_CHARS = 200
/** The browser may run a little ahead or behind the host; allow two days of skew. */
const MAX_DAY_SKEW_BACKWARDS = 2

interface StatsFile {
  version: typeof STATS_FILE_VERSION
  days: Record<string, DayStats>
}

/** Optional test seam; production always uses the host clock. */
export interface StatsStoreOptions {
  now?: () => Date
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

/** Calendar-day ordinal in UTC milliseconds; only used for validated day keys. */
function dayNumber(day: string): number {
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
  return date.getTime()
}

function invalidRequest(message: string): Pdf2CardError {
  return new Pdf2CardError(400, 'invalid-request', message)
}

function invalidDay(message: string): Pdf2CardError {
  return new Pdf2CardError(400, 'invalid-day', message)
}

function readCount(value: unknown, limit: number, field: string): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw invalidRequest(`${field} must be a non-negative integer.`)
  }
  if (value > limit) throw invalidRequest(`${field} must be at most ${limit}.`)
  return value
}

/** Validate book refs and merge repeated ids, keeping the latest title snapshot. */
function readBooks(value: unknown): StatsBookRef[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) throw invalidRequest('books must be an array of {id, title}.')
  if (value.length > MAX_STATS_BOOKS_PER_REQUEST) {
    throw invalidRequest(`books must contain at most ${MAX_STATS_BOOKS_PER_REQUEST} entries.`)
  }
  const merged = new Map<string, StatsBookRef>()
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || typeof entry.title !== 'string') {
      throw invalidRequest('Every book must be an object with string id and title.')
    }
    const id = entry.id.trim()
    const title = entry.title.trim()
    if (id.length === 0 || id.length > MAX_BOOK_ID_CHARS) {
      throw invalidRequest(`Book id must be 1-${MAX_BOOK_ID_CHARS} characters.`)
    }
    if (title.length === 0 || title.length > MAX_BOOK_TITLE_CHARS) {
      throw invalidRequest(`Book title must be 1-${MAX_BOOK_TITLE_CHARS} characters.`)
    }
    merged.set(id, { id, title })
  }
  return merged.size === 0 ? [] : [...merged.values()]
}

/**
 * Validate an untrusted `/stats` body. The host only accepts its own today and
 * the two calendar days behind it, because the browser may lag across midnight
 * but must not backdate arbitrary history.
 */
export function validateStatsDelta(payload: unknown, hostToday: string): StatsDeltaRequest {
  if (!isRecord(payload)) {
    throw invalidRequest('Expected a JSON body with day, seconds, cards, books.')
  }
  const day = payload.day
  if (!isDayKey(day)) throw invalidDay('day must be a real local calendar day formatted YYYY-MM-DD.')
  if (!isDayKey(hostToday)) throw invalidRequest('The host clock is not a calendar day.')
  const earliest = addDaysKey(hostToday, -MAX_DAY_SKEW_BACKWARDS)
  if (dayNumber(day) < dayNumber(earliest) || dayNumber(day) > dayNumber(hostToday)) {
    throw invalidDay(`day must be ${earliest} through ${hostToday}.`)
  }
  const seconds = readCount(payload.seconds, MAX_STATS_SECONDS_PER_REQUEST, 'seconds')
  const cards = readCount(payload.cards, MAX_STATS_CARDS_PER_REQUEST, 'cards')
  const books = readBooks(payload.books)
  return {
    day,
    ...(seconds === undefined ? {} : { seconds }),
    ...(cards === undefined ? {} : { cards }),
    ...(books === undefined ? {} : { books }),
  }
}

/** A submission with only zeroes and an empty book list changes nothing. */
function isEmptyDelta(delta: StatsDeltaRequest): boolean {
  return (delta.seconds ?? 0) === 0
    && (delta.cards ?? 0) === 0
    && (delta.books?.length ?? 0) === 0
}

/** Merge validated refs into a day's book list; an existing id keeps its slot but the new title. */
function mergeBooks(current: readonly StatsBookRef[], incoming: readonly StatsBookRef[] | undefined): StatsBookRef[] {
  const books = current.map(book => ({ id: book.id, title: book.title }))
  const index = new Map<string, number>()
  books.forEach((book, position) => { index.set(book.id, position) })
  for (const book of incoming ?? []) {
    const position = index.get(book.id)
    if (position === undefined) {
      index.set(book.id, books.length)
      books.push({ id: book.id, title: book.title })
    } else {
      books[position] = { id: book.id, title: book.title }
    }
  }
  return books
}

/** Clamp a requested window; a non-finite request falls back to the default. */
function windowSizeOf(windowDays: number): number {
  if (!Number.isFinite(windowDays)) return STATS_WINDOW_DAYS
  return Math.min(MAX_STATS_WINDOW_DAYS, Math.max(MIN_STATS_WINDOW_DAYS, Math.trunc(windowDays)))
}

function readDayStats(value: unknown, day: string, path: string): DayStats {
  if (!isRecord(value)) throw corruptStats(path)
  if (value.day !== day) throw corruptStats(path)
  if (typeof value.readingSeconds !== 'number' || !Number.isFinite(value.readingSeconds) || value.readingSeconds < 0) {
    throw corruptStats(path)
  }
  if (typeof value.cards !== 'number' || !Number.isFinite(value.cards) || value.cards < 0) throw corruptStats(path)
  if (!Array.isArray(value.books)) throw corruptStats(path)
  const books: StatsBookRef[] = []
  for (const entry of value.books) {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id.length === 0) throw corruptStats(path)
    if (typeof entry.title !== 'string') throw corruptStats(path)
    books.push({ id: entry.id, title: entry.title })
  }
  return { day, readingSeconds: value.readingSeconds, cards: value.cards, books }
}

function readStatsFile(value: unknown, path: string): Record<string, DayStats> {
  if (!isRecord(value) || value.version !== STATS_FILE_VERSION || !isRecord(value.days)) throw corruptStats(path)
  const days: Record<string, DayStats> = {}
  for (const [key, raw] of Object.entries(value.days)) {
    if (!isDayKey(key)) throw corruptStats(path)
    days[key] = readDayStats(raw, key, path)
  }
  return days
}

/** Path-aware corruption error; the advice names the exact file to move or delete. */
function corruptStats(path: string): Pdf2CardError {
  return new Pdf2CardError(
    500,
    'stats-corrupt',
    `Study stats at ${path} are unreadable. Move or delete that file before retrying.`,
  )
}

/** Serialized, atomic per-day aggregate store. */
export class StatsStore {
  readonly root: string
  readonly #path: string
  readonly #now: () => Date
  #chain: Promise<unknown> = Promise.resolve()

  constructor(root: string, options: StatsStoreOptions = {}) {
    this.root = root
    this.#path = join(root, 'stats.json')
    this.#now = options.now ?? (() => new Date())
  }

  /** A zero-filled window; a missing file counts as no history, not an error. */
  get(windowDays: number, todayKey?: string): Promise<StudyStats> {
    const today = todayKey ?? dayKeyOf(this.#now())
    return this.#serialize(async () => {
      const buckets = await this.#read()
      return this.#view(buckets, windowDays, today)
    })
  }

  /** Merge one increment, trim retention, and return the default window view. */
  add(delta: StatsDeltaRequest, todayKey?: string): Promise<StudyStats> {
    const today = todayKey ?? dayKeyOf(this.#now())
    return this.#serialize(async () => {
      const safe = validateStatsDelta(delta, today)
      const buckets = await this.#read()
      if (isEmptyDelta(safe)) return this.#view(buckets, STATS_WINDOW_DAYS, today)
      const key = safe.day
      const current = buckets[key] ?? { day: key, readingSeconds: 0, cards: 0, books: [] }
      const next: Record<string, DayStats> = {
        ...buckets,
        [key]: {
          day: key,
          readingSeconds: current.readingSeconds + (safe.seconds ?? 0),
          cards: current.cards + (safe.cards ?? 0),
          books: mergeBooks(current.books, safe.books),
        },
      }
      const kept = this.#trim(next, today)
      await this.#write(kept)
      return this.#view(kept, STATS_WINDOW_DAYS, today)
    })
  }

  /** Drop history older than the retention cutoff, keeping exactly the boundary day. */
  #trim(buckets: Record<string, DayStats>, today: string): Record<string, DayStats> {
    const cutoff = addDaysKey(today, -STATS_RETENTION_DAYS)
    const cutoffNumber = dayNumber(cutoff)
    const kept: Record<string, DayStats> = {}
    for (const [key, day] of Object.entries(buckets)) {
      if (dayNumber(key) >= cutoffNumber) kept[key] = day
    }
    return kept
  }

  /** Assemble the public view from a day map, clamping the requested window. */
  #view(buckets: Record<string, DayStats>, windowDays: number, today: string): StudyStats {
    const windowDaysSafe = windowSizeOf(windowDays)
    const days = buildDayWindow(buckets, windowDaysSafe, today)
    const last = days[days.length - 1]
    return {
      days,
      windowDays: windowDaysSafe,
      today: last ?? { day: today, readingSeconds: 0, cards: 0, books: [] },
      totals: summarizeDays(days),
      streak: computeStreak(buckets, today),
    }
  }

  async #read(): Promise<Record<string, DayStats>> {
    let raw: string
    try {
      raw = await readFile(this.#path, 'utf8')
    } catch (error) {
      if (isNotFound(error)) return {}
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw corruptStats(this.#path)
    }
    return readStatsFile(parsed, this.#path)
  }

  async #write(buckets: Record<string, DayStats>): Promise<void> {
    const file: StatsFile = { version: STATS_FILE_VERSION, days: buckets }
    await writeFileAtomic(this.#path, JSON.stringify(file))
  }

  #serialize<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.#chain.then(operation, operation)
    this.#chain = result.then(() => undefined, () => undefined)
    return result
  }
}
