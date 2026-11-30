/**
 * Pure day-bucketed study statistics shared by the host, the browser recorder,
 * the preview mock, and the node tests.
 *
 * The host stores aggregates keyed by the browser's local calendar day, but the
 * browser may be in a different time zone than the host, so every helper here
 * works on `YYYY-MM-DD` strings and local date getters only. No `toISOString`:
 * a UTC conversion would shift a day near midnight and split one reading
 * session across two buckets.
 *
 * No Node or browser globals are touched, so this file runs anywhere.
 */
import type { DayStats, StatsBookRef, StatsTotals } from './types.ts'

/** Default window: the last 30 days, today included. */
export const STATS_WINDOW_DAYS = 30

/** Highest heat level; the UI renders `is-0` … `is-4`. */
export const HEAT_LEVELS = 4

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MAX_WINDOW_DAYS = 366
const WEEKDAY_LABELS: readonly string[] = ['一', '二', '三', '四', '五', '六', '日']

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return lengths[month - 1] ?? 0
}

/** Local calendar day as `YYYY-MM-DD`; never `toISOString`. */
export function dayKeyOf(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** Strict shape plus a real calendar date (2026-02-29 is rejected, 2024-02-29 is not). */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_KEY_PATTERN.test(value)) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  if (year < 1 || month < 1 || month > 12 || day < 1) return false
  return day <= daysInMonth(year, month)
}

/** A local Date at noon, so a DST jump cannot move the calendar day. */
function dateOfDayKey(day: string): Date {
  const date = new Date(0, 0, 1, 12)
  date.setFullYear(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
  return date
}

/** Calendar-day arithmetic; month and year boundaries are handled by Date. */
export function addDaysKey(day: string, delta: number): string {
  if (!isDayKey(day) || !Number.isFinite(delta)) return day
  const date = dateOfDayKey(day)
  date.setDate(date.getDate() + Math.trunc(delta))
  return dayKeyOf(date)
}

function safeSeconds(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return 0
  return Math.trunc(value)
}

function copyBooks(books: readonly StatsBookRef[] | undefined): StatsBookRef[] {
  if (books === undefined) return []
  return books.map(book => ({ id: book.id, title: book.title }))
}

/** Zero-filled window ending on `todayKey`; `days.length` is the requested size. */
export function buildDayWindow(
  buckets: Record<string, DayStats>,
  windowDays: number,
  todayKey: string,
): DayStats[] {
  const size = Number.isFinite(windowDays)
    ? Math.min(MAX_WINDOW_DAYS, Math.max(1, Math.trunc(windowDays)))
    : 1
  const today = isDayKey(todayKey) ? todayKey : dayKeyOf(new Date())
  const days: DayStats[] = []
  let key = addDaysKey(today, -(size - 1))
  for (let index = 0; index < size; index += 1) {
    const bucket = buckets[key]
    days.push({
      day: key,
      readingSeconds: safeSeconds(bucket?.readingSeconds),
      cards: safeSeconds(bucket?.cards),
      books: copyBooks(bucket?.books),
    })
    key = addDaysKey(key, 1)
  }
  return days
}

function hasActivity(day: DayStats): boolean {
  return (Number.isFinite(day.readingSeconds) && day.readingSeconds > 0)
    || (Number.isFinite(day.cards) && day.cards > 0)
    || day.books.length > 0
}

/** Sums plus the distinct-book union and the number of active days. */
export function summarizeDays(days: DayStats[]): StatsTotals {
  let readingSeconds = 0
  let cards = 0
  let activeDays = 0
  const bookIds = new Set<string>()
  for (const day of days) {
    if (Number.isFinite(day.readingSeconds)) readingSeconds += Math.max(0, day.readingSeconds)
    if (Number.isFinite(day.cards)) cards += Math.max(0, day.cards)
    for (const book of day.books) bookIds.add(book.id)
    if (hasActivity(day)) activeDays += 1
  }
  return { readingSeconds, cards, books: bookIds.size, activeDays }
}

/**
 * Consecutive active days ending today. A gap stops the count, and no activity
 * today means 0 — a streak is about the current run, not the best run.
 */
export function computeStreak(buckets: Record<string, DayStats>, todayKey: string): number {
  if (!isDayKey(todayKey)) return 0
  const limit = Object.keys(buckets).length
  let streak = 0
  let key = todayKey
  while (streak < limit) {
    const bucket = buckets[key]
    if (bucket === undefined || !hasActivity(bucket)) break
    streak += 1
    key = addDaysKey(key, -1)
  }
  return streak
}

/** Heat bucket for one day; card-only activity still lights the first level. */
export function heatLevel(day: DayStats): 0 | 1 | 2 | 3 | 4 {
  if (!hasActivity(day)) return 0
  const seconds = Number.isFinite(day.readingSeconds) ? Math.max(0, day.readingSeconds) : 0
  if (seconds < 300) return 1
  if (seconds < 900) return 2
  if (seconds < 1800) return 3
  return 4
}

/** One cell of the contribution-style grid. */
export interface HeatCell {
  /** null marks a placeholder outside the window; it has no tooltip. */
  day: DayStats | null
  /** `YYYY-MM-DD`, or null for a placeholder. */
  key: string | null
  isToday: boolean
  level: 0 | 1 | 2 | 3 | 4
}

/** Seven rows (Monday→Sunday) × N columns, ready for direct rendering. */
export interface HeatGrid {
  /** Each column holds seven cells, Monday first. */
  columns: HeatCell[][]
  /** Month label for each column start, e.g. `10月`; the UI dedupes repeats. */
  monthLabels: string[]
  weekdayLabels: string[]
}

/** Seven-row grid with out-of-window placeholders; window cells stay exactly `days.length`. */
export function heatGrid(days: DayStats[], todayKey: string): HeatGrid {
  if (days.length === 0) return { columns: [], monthLabels: [], weekdayLabels: [...WEEKDAY_LABELS] }
  const first = days[0]
  const windowStart = first !== undefined && isDayKey(first.day)
    ? first.day
    : addDaysKey(todayKey, -(days.length - 1))
  const last = days[days.length - 1]
  const windowEnd = last !== undefined && isDayKey(last.day) ? last.day : todayKey
  const startDate = dateOfDayKey(windowStart)
  // JS counts Sunday as 0; shift so Monday is row 0.
  const lead = (startDate.getDay() + 6) % 7
  const gridStart = addDaysKey(windowStart, -lead)
  const byKey = new Map<string, DayStats>()
  for (const day of days) {
    if (isDayKey(day.day)) byKey.set(day.day, day)
  }
  const columns = Math.ceil((lead + days.length) / 7)
  const grid: HeatGrid = { columns: [], monthLabels: [], weekdayLabels: [...WEEKDAY_LABELS] }
  for (let column = 0; column < columns; column += 1) {
    const cells: HeatCell[] = []
    for (let row = 0; row < 7; row += 1) {
      const key = addDaysKey(gridStart, column * 7 + row)
      // The window is a contiguous run, so comparing against its ends keeps the
      // in-window cell count exactly equal to `days.length` even if the caller
      // passes a sparse or oddly ordered array.
      const inWindow = key >= windowStart && key <= windowEnd
      const day = inWindow
        ? (byKey.get(key) ?? { day: key, readingSeconds: 0, cards: 0, books: [] })
        : null
      cells.push({
        day,
        key: day === null ? null : key,
        isToday: day !== null && key === todayKey,
        level: day === null ? 0 : heatLevel(day),
      })
    }
    const firstKey = addDaysKey(gridStart, column * 7)
    const month = Number(firstKey.slice(5, 7))
    grid.columns.push(cells)
    grid.monthLabels.push(`${month}月`)
  }
  return grid
}
