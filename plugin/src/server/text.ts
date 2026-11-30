/**
 * Language-aware text helpers shared by chapter detection and card generation.
 *
 * The parser never rewrites source text except for the two conservative joins
 * documented here: CJK line joins omit the inter-line space, and a Latin line
 * ending in `word-` is repaired only when the next line starts lowercase.
 */

import type { BookLanguage } from '../shared/types.ts'

const HAN_RANGES: readonly (readonly [number, number])[] = [
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xf900, 0xfaff],
]
const KANA_RANGES: readonly (readonly [number, number])[] = [
  [0x3040, 0x30ff],
  [0x31f0, 0x31ff],
]

function inRanges(codePoint: number, ranges: readonly (readonly [number, number])[]): boolean {
  return ranges.some(([from, to]) => codePoint >= from && codePoint <= to)
}

/** True for Han ideographs, the script this build localizes cards for. */
export function isHanChar(char: string): boolean {
  const codePoint = char.codePointAt(0)
  return codePoint !== undefined && inRanges(codePoint, HAN_RANGES)
}

/** True for Han, kana, and CJK/fullwidth punctuation; used to join lines without a space. */
export function isCjkBoundary(char: string): boolean {
  const codePoint = char.codePointAt(0)
  if (codePoint === undefined) return false
  return inRanges(codePoint, HAN_RANGES)
    || inRanges(codePoint, KANA_RANGES)
    || (codePoint >= 0x3000 && codePoint <= 0x303f)
    || (codePoint >= 0xff00 && codePoint <= 0xffef)
}

function edgeChar(text: string, fromStart: boolean): string {
  const chars = [...text]
  const char = fromStart ? chars[0] : chars[chars.length - 1]
  return char ?? ''
}

/** Decide the paragraph language from character counts rather than a single glyph. */
export function detectLanguage(text: string): BookLanguage {
  let han = 0
  let kana = 0
  let latin = 0
  for (const char of text) {
    const codePoint = char.codePointAt(0)
    if (codePoint === undefined) continue
    if (inRanges(codePoint, HAN_RANGES)) han++
    else if (inRanges(codePoint, KANA_RANGES)) kana++
    else if ((codePoint >= 0x41 && codePoint <= 0x5a) || (codePoint >= 0x61 && codePoint <= 0x7a)) latin++
  }
  const total = han + kana + latin
  if (total === 0) return 'other'
  if (han >= 40 && han / total >= 0.25 && kana <= han * 0.1) return 'zh'
  return latin > 0 ? 'en' : 'other'
}

/**
 * Join two source lines/headings. CJK boundaries omit the space; `word-` plus a
 * lowercase continuation is repaired, everything else remains verbatim.
 */
export function joinText(left: string, right: string): string {
  const head = left.trim()
  const tail = right.trim()
  if (!head) return tail
  if (!tail) return head
  if (/[A-Za-z0-9]-$/.test(head) && /^[a-z]/.test(tail)) return head.slice(0, -1) + tail
  return isCjkBoundary(edgeChar(head, false)) || isCjkBoundary(edgeChar(tail, true))
    ? head + tail
    : `${head} ${tail}`
}

/** Count words for Latin text and characters for CJK text, so card sizes scale honestly. */
export function countWords(text: string, language: BookLanguage): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  if (language === 'zh') {
    let count = 0
    for (const char of trimmed) if (isHanChar(char)) count++
    const latinRuns = trimmed.match(/[A-Za-z0-9]+/g)
    return count + (latinRuns?.length ?? 0)
  }
  return trimmed.split(/\s+/).length
}

/**
 * Split a paragraph into sentences. Latin text needs whitespace after terminal
 * punctuation; CJK text splits directly after `。！？` (with an optional closer).
 */
export function splitSentences(text: string, language: BookLanguage): string[] {
  const parts = language === 'zh'
    ? text.split(/(?<=[。！？][”’」』）)〕］]?)/)
    : text.split(/(?<=[.!?]["'”’)\]]?)\s+(?=[A-Z0-9"'“(--])/)
  const sentences: string[] = []
  for (const part of parts) {
    const sentence = part.trim()
    if (!sentence) continue
    // A stray fragment stays with its predecessor so the excerpt never loses text.
    if (sentences.length > 0 && sentence.length < (language === 'zh' ? 4 : 8)) {
      sentences[sentences.length - 1] = joinText(sentences[sentences.length - 1] ?? '', sentence)
    } else sentences.push(sentence)
  }
  return sentences
}

/** Join excerpt sentences the way the source language delimits them. */
export function joinSentences(sentences: readonly string[], language: BookLanguage): string {
  return sentences.join(language === 'zh' ? '' : ' ')
}

/** Drop a printed chapter/section number from a heading for card faces. */
export function cleanTitle(raw: string): string {
  return raw
    .replace(/^\s*chapter\s+(?:\d+|[ivxlcdm]+)\s*[.:：、-]?\s*/i, '')
    .replace(/^\s*第\s*[0-9一二三四五六七八九十百零〇]+\s*[章节篇部卷回]\s*[：:.\s]*/, '')
    .replace(/^\s*§\s*\d{1,2}(?:\.\d{1,2})?\s*[.:、]?\s*/, '')
    .replace(/^\s*\d{1,2}(?:\.\d{1,2})?\s*[.:、]?\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 }

function romanToNumber(value: string): number | null {
  let total = 0
  let previous = 0
  for (const char of value.toLowerCase().split('').reverse()) {
    const current = ROMAN[char]
    if (current === undefined) return null
    total += current < previous ? -current : current
    previous = Math.max(previous, current)
  }
  return total > 0 ? total : null
}

const CN_DIGITS: Record<string, number> = {
  零: 0, 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
}

/** Parse `十`, `十七`, `二十三`, `一百`-style printed chapter numbers. */
export function chineseNumber(value: string): number | null {
  if (!value) return null
  if (/^\d+$/.test(value)) return Number(value)
  if (value.includes('百')) {
    const [hundreds, rest = ''] = value.split('百')
    const base = (CN_DIGITS[hundreds ?? ''] ?? 1) * 100
    const tail = chineseNumber(rest) ?? 0
    return base + tail
  }
  if (value.includes('十')) {
    const [tensRaw, onesRaw = ''] = value.split('十')
    const tens = tensRaw ? CN_DIGITS[tensRaw] ?? 1 : 1
    const ones = onesRaw ? CN_DIGITS[onesRaw] ?? 0 : 0
    return tens * 10 + ones
  }
  if (value.length === 1) return CN_DIGITS[value] ?? null
  return null
}

/** Printed chapter number from an outline/font heading, or null when unnumbered. */
export function chapterNumberFromTitle(raw: string): number | null {
  const latin = raw.match(/^\s*chapter\s+(\d+|[ivxlcdm]+)\b/i)
  if (latin) {
    const value = latin[1] ?? ''
    return /^\d+$/.test(value) ? Number(value) : romanToNumber(value)
  }
  const cjk = raw.match(/^\s*第\s*([0-9一二三四五六七八九十百零〇]+)\s*[章节篇部卷回]/)
  if (cjk) return chineseNumber(cjk[1] ?? '')
  const arabic = raw.match(/^\s*(\d{1,3})\s+\S/)
  if (arabic) return Number(arabic[1])
  return null
}

/** A heading line that carries a printed chapter marker. */
export function isChapterHeadingText(text: string): boolean {
  return /^\s*(?:chapter\s+(?:\d+|[ivxlcdm]+)\b|第\s*[0-9一二三四五六七八九十百零〇]+\s*[章节篇部卷回])/i.test(text)
    || (/^\s*\d{1,3}\s+\S/.test(text) && !/^\s*\d{1,2}\.\d/.test(text))
}

/** A heading line that carries a printed section marker. */
export function isSectionHeadingText(text: string): boolean {
  return /^\s*\d{1,2}\.\d{1,2}\s*[.:、]?\s+\S/.test(text)
    || /^\s*第\s*[0-9一二三四五六七八九十百零〇]+\s*节/.test(text)
    || /^\s*§\s*\d/.test(text)
}

/** Split `4.4 Deep modules` / `第4节 深层模块` into its number and title. */
export function parseSectionLabel(raw: string): { num: string | null; title: string } {
  const trimmed = raw.trim()
  const numbered = trimmed.match(/^(\d{1,2}\.\d{1,2})\s*[.:、]?\s*(.*)$/)
  if (numbered) {
    const num = numbered[1] ?? ''
    const title = (numbered[2] ?? '').trim()
    return { num, title: title || num }
  }
  const cjk = trimmed.match(/^(第\s*[0-9一二三四五六七八九十百零〇]+\s*节)\s*[：:.\s]*(.*)$/)
  if (cjk) {
    const num = (cjk[1] ?? '').replace(/\s+/g, '')
    const title = (cjk[2] ?? '').trim()
    return { num, title: title || num }
  }
  const section = trimmed.match(/^(§\s*\d{1,2}(?:\.\d{1,2})?)\s*[.:、]?\s*(.*)$/)
  if (section) {
    const num = (section[1] ?? '').replace(/\s+/g, '')
    const title = (section[2] ?? '').trim()
    return { num, title: title || num }
  }
  return { num: null, title: cleanTitle(trimmed) || trimmed }
}

/** Localized copy generated by the host (card faces, caveats, fallback titles). */
export interface BookCopy {
  chapterHeading: (num: number | null) => string
  takeawayHeading: string
  pagesRange: (start: number, end: number) => string
  warnings: {
    outline: string
    fontSize: string
    inline: string
    fixedPages: (window: number) => string
    headersRemoved: string
    titleFromFilename: string
    chapterWithoutSections: string
  }
}

const EN_COPY: BookCopy = {
  chapterHeading: num => (num === null ? 'Chapter' : `Chapter ${num}`),
  takeawayHeading: 'Key takeaway',
  pagesRange: (start, end) => `pages ${start}–${end}`,
  warnings: {
    outline: 'Chapter boundaries came from the PDF outline.',
    fontSize: 'Chapter boundaries were detected from heading font sizes; a few may be misdetected.',
    inline: 'Chapter boundaries came from inline section numbers, so the split is approximate.',
    fixedPages: window => `No reliable chapter markers were found; the book was split into ${window}-page sections.`,
    headersRemoved: 'Repeated running headers and footers were removed from the text.',
    titleFromFilename: 'The PDF carries no title metadata, so the title came from the filename.',
    chapterWithoutSections: 'Some chapters have no section headings, so their cards cover the whole chapter.',
  },
}

const ZH_COPY: BookCopy = {
  chapterHeading: num => (num === null ? '章节' : `第 ${num} 章`),
  takeawayHeading: '核心要点',
  pagesRange: (start, end) => `第 ${start}–${end} 页`,
  warnings: {
    outline: '章节边界来自 PDF 目录大纲。',
    fontSize: '章节边界根据标题字号推断，可能有个别误判。',
    inline: '章节边界来自正文中的小节编号，切分结果较粗略。',
    fixedPages: window => `未找到可靠的章节标记，已按每 ${window} 页切分。`,
    headersRemoved: '已从正文中移除重复的页眉页脚。',
    titleFromFilename: 'PDF 没有提供书名元数据，标题取自文件名。',
    chapterWithoutSections: '部分章节没有小节标题，卡片按整章生成。',
  },
}

/** Chinese books get Chinese generated copy; every other language gets English. */
export function copyFor(language: BookLanguage): BookCopy {
  return language === 'zh' ? ZH_COPY : EN_COPY
}
