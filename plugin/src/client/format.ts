/**
 * Small display helpers shared by the shelf and the reader. Chinese UI copy,
 * book text untouched.
 */
import type { BookSummary, Chapter, ReadingProgress } from '../shared/types.ts'
import { isDayKey } from '../shared/stats.ts'

const dateFormatter = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' })
const yearFormatter = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'numeric' })

/** `N 章 · M 张卡 · P 页` */
export function bookMeta(book: BookSummary): string {
  return `${book.chapterCount} 章 · ${book.cardCount} 张卡 · ${book.pageCount} 页`
}

/** Compact import stamp; the full ISO date stays in the title attribute. */
export function formatImportedDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '日期未知'
  const now = new Date()
  return date.getFullYear() === now.getFullYear()
    ? `${dateFormatter.format(date)} 导入`
    : `${yearFormatter.format(date)} 导入`
}

/** Reading completion for a book, derived from the chapter position. */
export function progressOf(book: BookSummary, progress: ReadingProgress | undefined): {
  percent: number
  label: string
  started: boolean
} {
  if (progress === undefined) return { percent: 0, label: '未开始', started: false }
  const chapters = Math.max(1, book.chapterCount)
  const percent = Math.min(100, Math.max(1, Math.round(((progress.chapterIndex + 1) / chapters) * 100)))
  return { percent, label: `已读 ${percent}%`, started: true }
}

/** One chapter's option text in the compact chapter select. */
export function chapterLabel(chapter: Chapter, total: number): string {
  return `第 ${chapter.index} / ${total} 章 · ${chapter.title}`
}

/** 1,234 (never part of a URL or a key). */
export function formatCount(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value)
}

/**
 * Reading duration for the stats board: minutes below an hour, hours + minutes
 * above it, and "不到 1 分钟" for a bucket that only saw card flips. Pure so the
 * node tests can pin the thresholds without a DOM.
 */
export function formatStatsDuration(seconds: number): string {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.trunc(seconds)) : 0
  if (value < 60) return '不到 1 分钟'
  if (value < 3600) return `${Math.floor(value / 60)} 分钟`
  const hours = Math.floor(value / 3600)
  const minutes = Math.floor((value % 3600) / 60)
  return minutes === 0 ? `${hours} 小时` : `${hours} 小时 ${minutes} 分`
}

const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * `11月28日` for a `YYYY-MM-DD` key; the caller decides when to say 今天 instead.
 * An invalid key is returned untouched, so a tooltip never shows `NaN月` or a
 * date the calendar does not have (2026-02-30). Validity reuses the shared
 * `isDayKey`, keeping the day rules in exactly one place.
 */
export function formatDayLabel(day: string): string {
  if (!isDayKey(day)) return day
  const match = DAY_KEY_PATTERN.exec(day)
  if (match === null) return day
  const month = match[2]
  const date = match[3]
  if (month === undefined || date === undefined) return day
  return `${Number(month)}月${Number(date)}日`
}

/** Compare a leading chapter-title block without caring about spacing. */
export function sameTitle(a: string, b: string): boolean {
  const normalize = (text: string): string => text.replace(/\s+/g, '').toLocaleLowerCase()
  return normalize(a) === normalize(b)
}

/** First visible character of a title, for the cover tile. */
export function coverInitial(title: string): string {
  const chars = Array.from(title.trim())
  return (chars[0] ?? '书').toLocaleUpperCase()
}

const COVER_PALETTES: ReadonlyArray<{ from: string; to: string }> = [
  { from: '#476452', to: '#26382e' },
  { from: '#7b5f42', to: '#45301f' },
  { from: '#4d5e6d', to: '#2a353f' },
  { from: '#6d5864', to: '#392d36' },
]

/** A stable gradient per book so the shelf reads as a set of covers. */
export function coverPalette(seed: string): { from: string; to: string } {
  let hash = 0
  for (const character of seed) {
    hash = (Math.imul(hash, 31) + (character.codePointAt(0) ?? 0)) >>> 0
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length] ?? { from: '#476452', to: '#26382e' }
}
