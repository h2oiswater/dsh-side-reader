/**
 * Validation and mapping for model-produced rich cards.
 *
 * The model returns the canonical snake_case rich-card JSON (see
 * `docs/card.schema.json`); this module turns it into the plugin's `Card`
 * envelope while enforcing the rules a JSON Schema cannot express:
 *
 *  - 4–8 cards, unique questions, required text lengths and the question mark;
 *  - official-code provenance: `verbatim` lines must appear in the chapter text;
 *  - comment-only blocks, <2-line new examples, duplicate code, bad pages;
 *  - page ranges/section labels expanded and clamped to the chapter;
 *  - invalid code drops the whole code pair (official + new example) but keeps
 *    the card; only genuinely thin/missing cards are rejected.
 *
 * Salvageable defects (tag, nav, question mark, page list, long strings) are
 * repaired locally with warnings; a deck below the minimum is returned as a
 * failure so `generate.ts` can run its single repair request.
 */

import { createHash } from 'node:crypto'
import type {
  BackToBook, Block, Card, CardTag, Chapter, NewExample, OfficialCode, RichCard,
} from '../shared/types.ts'
import { parseSectionLabel } from './text.ts'

/** A deck must produce at least this many valid cards. */
export const MIN_CARDS = 4
/** Cards beyond this count are dropped with a warning. */
export const MAX_CARDS = 8

const CARD_TAGS: readonly CardTag[] = ['理解原理', '应用判断', '辨析概念', '方法步骤', '边界条件']

const CODE_LANGUAGES = [
  'c', 'cpp', 'java', 'dart', 'python', 'javascript', 'typescript', 'tcl',
  'shell', 'sql', 'text', 'mixed', 'other',
] as const

type CodeLanguage = (typeof CODE_LANGUAGES)[number]

const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  dart: 'Dart',
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  tcl: 'Tcl',
  shell: 'Shell',
  sql: 'SQL',
  text: 'Text',
  mixed: 'Mixed',
  other: 'Other',
}

const HASH_COMMENT_LANGUAGES = new Set<string>(['python', 'shell', 'tcl'])

/** Chapter-scoped inputs for validation. */
export interface ValidationContext {
  chapter: Chapter
  /** Zero-based position in `BookDetail.chapters`. */
  chapterIndex: number
  /** Whitespace-normalized concatenation of every chapter block. */
  corpus: string
}

/** Result of validating one model deck. */
export type DeckValidation =
  | { ok: true; cards: Card[]; warnings: string[]; dropped: number }
  | { ok: false; errors: string[]; warnings: string[]; dropped: number }

/** Build the context once per request (the corpus is used by every card). */
export function createValidationContext(chapter: Chapter, chapterIndex: number): ValidationContext {
  return { chapter, chapterIndex, corpus: buildVerbatimCorpus(chapter.blocks) }
}

/** Concatenate blocks with normalized whitespace, for verbatim code checks. */
export function buildVerbatimCorpus(blocks: readonly Block[]): string {
  return blocks
    .map(block => normalizeForMatch(block.text))
    .filter(text => text.length > 0)
    .join(' ')
}

function normalizeForMatch(text: string): string {
  return text.replace(/[\u00a0\u3000]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Parse a model answer into JSON without trusting it to be pure JSON:
 * try the whole text, fenced blocks, then the first `{`/last `}` (or array).
 */
export function extractJson(text: string): unknown {
  const trimmed = text.replace(/^\uFEFF/, '').trim()
  if (!trimmed) throw new Error('模型没有返回任何文本。')

  const candidates: string[] = []
  const fence = /```(?:json|JSON)?\s*([\s\S]*?)```/g
  let match: RegExpExecArray | null
  while ((match = fence.exec(trimmed)) !== null) {
    const body = match[1]
    if (body && body.trim().length > 0) candidates.push(body.trim())
  }
  candidates.push(trimmed)

  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(trimmed.slice(firstBrace, lastBrace + 1))

  const firstBracket = trimmed.indexOf('[')
  const lastBracket = trimmed.lastIndexOf(']')
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    candidates.push(trimmed.slice(firstBracket, lastBracket + 1))
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate) as unknown
    } catch {
      // Try the next, less strict extraction.
    }
  }
  throw new Error('模型输出不是合法 JSON。')
}

/** Validate one deck and map every accepted card onto the plugin contract. */
export function validateDeck(raw: unknown, context: ValidationContext): DeckValidation {
  const warnings: string[] = []
  let dropped = 0
  const cardErrors: string[] = []

  let list: unknown[]
  if (Array.isArray(raw)) {
    list = raw
  } else if (isRecord(raw) && Array.isArray(raw.cards)) {
    list = raw.cards
  } else {
    return {
      ok: false,
      errors: ['输出必须是形如 {"cards": [...]} 的 JSON 对象。'],
      warnings,
      dropped,
    }
  }

  if (list.length === 0) {
    return { ok: false, errors: ['模型没有返回任何卡片。'], warnings, dropped }
  }
  if (list.length > MAX_CARDS) {
    dropped += list.length - MAX_CARDS
    warnings.push(`模型返回了 ${list.length} 张卡，已保留前 ${MAX_CARDS} 张。`)
    list = list.slice(0, MAX_CARDS)
  }

  const cards: Card[] = []
  const seenQuestions = new Set<string>()
  const seenOfficialHashes = new Set<string>()
  const seenNewHashes = new Set<string>()

  for (let index = 0; index < list.length; index++) {
    const position = index + 1
    const result = mapCard(list[index], context, position, seenOfficialHashes, seenNewHashes)
    warnings.push(...result.warnings)
    if (!result.card) {
      dropped++
      if (result.errors.length > 0) {
        cardErrors.push(`第 ${position} 张卡：${result.errors.join('；')}`)
      }
      warnings.push(`第 ${position} 张卡未通过校验，已丢弃。`)
      continue
    }
    const key = questionKey(result.card.front)
    if (seenQuestions.has(key)) {
      dropped++
      cardErrors.push(`第 ${position} 张卡：question 与前面的卡重复。`)
      warnings.push(`第 ${position} 张卡的问题与其他卡重复，已丢弃。`)
      continue
    }
    seenQuestions.add(key)
    cards.push(result.card)
  }

  if (cards.length < MIN_CARDS) {
    const errors = [`最终只有 ${cards.length} 张有效卡片，至少需要 ${MIN_CARDS} 张。`]
    for (const error of cardErrors.slice(0, 12)) errors.push(error)
    return { ok: false, errors, warnings, dropped }
  }

  return {
    ok: true,
    cards: cards.map((card, index) => renumber(card, index + 1, context)),
    warnings,
    dropped,
  }
}

interface MapResult {
  card?: Card
  errors: string[]
  warnings: string[]
}

function mapCard(
  raw: unknown,
  context: ValidationContext,
  position: number,
  seenOfficialHashes: Set<string>,
  seenNewHashes: Set<string>,
): MapResult {
  const warnings: string[] = []
  const errors: string[] = []
  if (!isRecord(raw)) return { errors: ['不是 JSON 对象。'], warnings }

  const rawQuestion = trimmedString(raw.question)
  let question: string | null = null
  if (!rawQuestion) {
    errors.push('question 缺失。')
  } else if (rawQuestion.length < 6) {
    errors.push('question 太短（至少 6 字符）。')
  } else {
    question = normalizeQuestion(rawQuestion, position, warnings)
  }

  const cardFace = readBodyField(raw, 'card_face', 20, 600, position, errors, warnings)
  const expansion = readBodyField(raw, 'expansion', 40, 3000, position, errors, warnings)
  const bookExample = readBodyField(raw, 'book_example', 10, 1500, position, errors, warnings)
  const recall = readBodyField(raw, 'recall', 6, 300, position, errors, warnings)

  let nav = trimmedString(raw.nav)
  if (!nav || nav.length < 2 || nav.length > 12) {
    nav = fallbackNav(question)
    warnings.push(`第 ${position} 张卡的 nav 不在 2–12 字符内，已用问题前缀代替。`)
  }
  const tag = readTag(raw.tag, position, warnings)

  const backToBook = mapBackToBook(raw.back_to_book, context, position, errors, warnings)

  // Do not touch the per-deck code dedupe sets for a card that is already
  // invalid: a later card must stay free to use that code block.
  if (!question || !cardFace || !expansion || !bookExample || !recall || !backToBook) {
    return { errors, warnings }
  }

  let officialCode: OfficialCode | undefined
  let newExample: NewExample | undefined
  if (raw.official_code !== undefined && raw.official_code !== null) {
    const official = mapOfficialCode(raw.official_code, context, position, seenOfficialHashes, warnings)
    if (!official.code) {
      if (official.failure === 'verbatim') {
        warnings.push(`第 ${position} 张卡的原书代码未能在原文中核对，已移除代码块`)
      } else if (official.failure === 'invalid') {
        warnings.push(`第 ${position} 张卡的代码块不合法，已移除代码块。`)
      }
    } else {
      const example = mapNewExample(raw.new_example, official.code, context, position, seenNewHashes, warnings)
      if (!example.example) {
        warnings.push(`第 ${position} 张卡的新例子不合法，已移除代码块。`)
      } else {
        officialCode = official.code
        newExample = example.example
      }
    }
  } else if (raw.new_example !== undefined && raw.new_example !== null) {
    warnings.push(`第 ${position} 张卡只有新例子、没有原书代码，已移除代码块。`)
  }

  const rich: RichCard = {
    num: '00',
    nav,
    tag,
    question,
    cardFace,
    expansion,
    bookExample,
    ...(officialCode ? { officialCode } : {}),
    ...(newExample ? { newExample } : {}),
    recall,
    backToBook,
  }

  const firstSection = backToBook.sections[0]
  const section = firstSection
    ? sectionTextFor(context.chapter, firstSection)
    : (backToBook.sectionsLabel ?? null)

  const card: Card = {
    id: '',
    section,
    front: question,
    back: cardFace,
    excerpt: officialCode?.code ?? bookExample,
    page: backToBook.pages[0] ?? context.chapter.startPage,
    pages: backToBook.pages,
    kind: 'qa',
    origin: 'llm',
    rich,
  }
  return { card, errors, warnings }
}

function renumber(card: Card, position: number, context: ValidationContext): Card {
  const chapterTag = context.chapter.num ?? context.chapterIndex + 1
  const num = String(position).padStart(2, '0')
  return {
    ...card,
    id: `ch${chapterTag}-llm-${num}`,
    rich: card.rich ? { ...card.rich, num } : undefined,
  }
}

function mapBackToBook(
  raw: unknown,
  context: ValidationContext,
  position: number,
  errors: string[],
  warnings: string[],
): BackToBook | null {
  if (!isRecord(raw)) {
    errors.push('back_to_book 缺失或不是对象。')
    return null
  }

  let sections = readSections(raw.sections)
  const sectionsLabel = trimmedString(raw.sections_label) ?? undefined
  let backText = trimmedString(raw.text)

  let pages = readPageNumbers(raw.pages)
  pages = pages.concat(numbersFromCitation(backText ?? ''))
  pages = filterPages(pages, context.chapter)
  if (pages.length === 0) {
    pages = [context.chapter.startPage]
    warnings.push(`第 ${position} 张卡的回原书页码缺失或超出本章范围，已使用章节起始页。`)
  }

  if (!backText) {
    const label = sectionsLabel ?? (sections[0] ? `§${sections[0]}` : `第 ${context.chapter.num ?? context.chapterIndex + 1} 章`)
    const pageText = pages.length > 0 ? `PDF ${pages.join('、')} 页` : `PDF ${context.chapter.startPage} 页`
    backText = `${label} · ${pageText}。`
    warnings.push(`第 ${position} 张卡的 back_to_book.text 缺失，已按小节和页码补全。`)
  }

  return {
    text: backText,
    sections,
    ...(sectionsLabel ? { sectionsLabel } : {}),
    pages,
  }
}

function mapOfficialCode(
  raw: unknown,
  context: ValidationContext,
  position: number,
  seenHashes: Set<string>,
  warnings: string[],
): { code?: OfficialCode; failure?: 'verbatim' | 'invalid' | 'duplicate' } {
  if (!isRecord(raw)) return { failure: 'invalid' }
  const caption = trimmedString(raw.caption)
  if (!caption || caption.length < 2) return { failure: 'invalid' }

  let language = readCodeLanguage(raw.language, position, warnings)
  if (!language) return { failure: 'invalid' }

  const rawProvenance = typeof raw.provenance === 'string' ? raw.provenance.trim().toLowerCase() : ''
  const provenance = rawProvenance === 'verbatim' || rawProvenance === 'paraphrased'
    ? rawProvenance
    : null
  if (!provenance) return { failure: 'invalid' }
  const provenanceLabel = provenance === 'verbatim' ? '逐字照录' : '据书中描述整理'

  const sourcePage = typeof raw.page === 'string' ? raw.page : ''
  let pages = readPageNumbers(raw.pages)
  pages = pages.concat(numbersFromCitation(sourcePage))
  pages = filterPages(pages, context.chapter)
  if (pages.length === 0) {
    pages = [context.chapter.startPage]
    warnings.push(`第 ${position} 张卡的原书代码页码缺失或超出本章范围，已使用章节起始页。`)
  }

  if (typeof raw.code !== 'string') return { failure: 'invalid' }
  const code = normalizeNewlines(raw.code)
  if (code.length === 0 || hasTrailingBlankLine(code)) return { failure: 'invalid' }
  const lineCount = code.split('\n').length
  if (countCodeLines(code, language) < 1) return { failure: 'invalid' }
  if (provenance === 'verbatim' && !linesAppearInCorpus(code, context.corpus)) {
    return { failure: 'verbatim' }
  }

  const hash = hashCode(code)
  if (seenHashes.has(hash)) {
    warnings.push(`第 ${position} 张卡的原书代码与本章前面的卡逐字重复，已移除代码块。`)
    return { failure: 'duplicate' }
  }
  seenHashes.add(hash)

  let languages = readCodeLanguages(raw.languages)
  if (language === 'mixed') {
    if (!languages || languages.length < 2) {
      warnings.push(`第 ${position} 张卡的 mixed 代码缺少 languages，已按单一语言处理。`)
      language = languages?.[0] ?? 'other'
      languages = [language]
    }
  } else if (languages) {
    languages = [language]
  }

  const pageLabel = formatPageLabel(pages)
  const providedNote = trimmedString(raw.source_note)
  const sourceNote = providedNote
    && providedNote.includes('原书代码')
    && providedNote.includes(provenanceLabel)
    && providedNote.includes(pageLabel)
    ? providedNote
    : `${CODE_LANGUAGE_LABELS[language]} · 原书代码 · ${pageLabel} · ${provenanceLabel}`

  const figure = trimmedString(raw.figure) ?? undefined
  const sectionLabel = trimmedString(raw.section_label) ?? undefined
  const note = trimmedString(raw.note) ?? undefined
  let transcribedFrom: 'text_layer' | 'figure_image' | undefined
  const rawTranscribed = trimmedString(raw.transcribed_from)
  if (rawTranscribed === 'text_layer' || rawTranscribed === 'figure_image') transcribedFrom = rawTranscribed
  if (figure) transcribedFrom = 'figure_image'

  return {
    code: {
      caption,
      language,
      ...(languages ? { languages } : {}),
      sourceNote,
      code,
      lineCount,
      page: formatPageLabel(pages),
      pages,
      provenance,
      provenanceLabel,
      ...(figure ? { figure } : {}),
      ...(sectionLabel ? { sectionLabel } : {}),
      ...(transcribedFrom ? { transcribedFrom } : {}),
      ...(note ? { note } : {}),
    },
  }
}

function mapNewExample(
  raw: unknown,
  official: OfficialCode,
  context: ValidationContext,
  position: number,
  seenHashes: Set<string>,
  warnings: string[],
): { example?: NewExample } {
  if (!isRecord(raw)) return {}
  const caption = trimmedString(raw.caption)
  if (!caption || caption.length < 2) return {}
  const language = readCodeLanguage(raw.language, position, warnings)
  if (!language) return {}
  const prose = trimmedString(raw.prose)
  if (!prose) return {}
  if (typeof raw.code !== 'string') return {}

  const code = normalizeNewlines(raw.code)
  if (code.length === 0 || hasTrailingBlankLine(code)) return {}
  if (countCodeLines(code, language) < 2) return {}
  if (code === official.code) {
    warnings.push(`第 ${position} 张卡的新例子与原书代码完全相同，已移除代码块。`)
    return {}
  }
  const hash = hashCode(code)
  if (seenHashes.has(hash)) {
    warnings.push(`第 ${position} 张卡的新例子与本章前面的卡重复，已移除代码块。`)
    return {}
  }

  let pages = readPageNumbers(raw.pages)
  pages = pages.concat(numbersFromCitation(typeof raw.page === 'string' ? raw.page : ''))
  pages = filterPages(pages, context.chapter)
  if (pages.length === 0 && (raw.pages !== undefined || typeof raw.page === 'string')) {
    warnings.push(`第 ${position} 张卡的新例子页码超出本章范围，已省略页码。`)
  }

  seenHashes.add(hash)
  const focus = trimmedString(raw.focus) ?? undefined
  const note = trimmedString(raw.note) ?? undefined
  const providedNote = trimmedString(raw.source_note)
  const sourceNote = providedNote && providedNote.length >= 5
    ? providedNote
    : `${CODE_LANGUAGE_LABELS[language]} · 新例子${focus ? ` · ${focus}` : ''}`

  return {
    example: {
      caption,
      language,
      sourceNote,
      code,
      lineCount: code.split('\n').length,
      prose,
      ...(focus ? { focus } : {}),
      ...(pages.length > 0 ? { page: formatPageLabel(pages), pages } : {}),
      ...(note ? { note } : {}),
    },
  }
}

function readBodyField(
  raw: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
  position: number,
  errors: string[],
  warnings: string[],
): string | null {
  const value = trimmedString(raw[key])
  if (!value) {
    errors.push(`${key} 缺失。`)
    return null
  }
  if (value.length < min) {
    errors.push(`${key} 太短（至少 ${min} 字符）。`)
    return null
  }
  if (value.length > max) {
    warnings.push(`第 ${position} 张卡的 ${key} 过长，已截断。`)
    return truncateText(value, max)
  }
  return value
}

function normalizeQuestion(question: string, position: number, warnings: string[]): string {
  let value = question
  if (value.length > 120) {
    value = value.slice(0, 119).trimEnd()
    warnings.push(`第 ${position} 张卡的问题过长，已截断。`)
  }
  if (!/[?？]$/.test(value)) {
    value = `${value.replace(/[。.!！;；,，、\s]+$/u, '')}？`
    warnings.push(`第 ${position} 张卡的问题缺少问号，已补上。`)
  }
  return value
}

function fallbackNav(question: string | null): string {
  const source = (question ?? '').replace(/[\s\p{P}\p{S}]+/gu, '')
  const candidate = source.slice(0, 8)
  return candidate.length >= 2 ? candidate : '要点'
}

function readTag(value: unknown, position: number, warnings: string[]): CardTag {
  const tag = trimmedString(value)
  if (tag && (CARD_TAGS as readonly string[]).includes(tag)) return tag as CardTag
  warnings.push(`第 ${position} 张卡的 tag 不在允许值内，已回退为“理解原理”。`)
  return '理解原理'
}

function readCodeLanguage(value: unknown, position: number, warnings: string[]): CodeLanguage | null {
  const text = trimmedString(value)?.toLowerCase()
  if (!text) return null
  if ((CODE_LANGUAGES as readonly string[]).includes(text)) return text as CodeLanguage
  warnings.push(`第 ${position} 张卡的代码语言 "${text}" 不认识，已标为 other。`)
  return 'other'
}

function readCodeLanguages(value: unknown): CodeLanguage[] | undefined {
  if (!Array.isArray(value)) return undefined
  const languages: CodeLanguage[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const language = item.trim().toLowerCase()
    if ((CODE_LANGUAGES as readonly string[]).includes(language) && !languages.includes(language as CodeLanguage)) {
      languages.push(language as CodeLanguage)
    }
  }
  return languages.length > 0 ? languages : undefined
}

function readSections(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,，、;；]/)
      : []
  const sections: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') continue
    const section = normalizeSection(item)
    if (section && !sections.includes(section)) sections.push(section)
  }
  return sections
}

function normalizeSection(value: string): string | null {
  const raw = value.trim()
  if (!raw) return null
  const withoutMark = raw.replace(/^§\s*/, '')
  if (/^\d{1,2}(?:\.\d{1,2})?$/.test(withoutMark)) return withoutMark
  if (/^第\s*[0-9一二三四五六七八九十百零〇]+\s*节$/.test(raw)) return raw.replace(/\s+/g, '')
  return null
}

function sectionTextFor(chapter: Chapter, section: string): string {
  for (const block of chapter.blocks) {
    if (block.kind !== 'heading') continue
    const parsed = parseSectionLabel(block.text)
    if (parsed.num === section && parsed.title !== section) return `${parsed.num} ${parsed.title}`
  }
  return section
}

function readPageNumbers(value: unknown): number[] {
  if (!Array.isArray(value)) return []
  const pages: number[] = []
  for (const item of value) {
    if (typeof item === 'number' && Number.isFinite(item)) pages.push(Math.trunc(item))
    else if (typeof item === 'string') pages.push(...numbersFromCitation(item))
  }
  return pages
}

/** Expand `p.85–86`, `p.35 / p.37`, `PDF 31–32 页`, and `第 31 页`. */
function numbersFromCitation(text: string): number[] {
  if (!text) return []
  const pages: number[] = []
  const patterns = [
    /\bp\.\s*(\d{1,4})(?:\s*[–—-]\s*(?:p\.\s*)?(\d{1,4}))?/gi,
    /(?:PDF\s*)?(\d{1,4})(?:\s*[–—-]\s*(\d{1,4}))?\s*页/gi,
    /第\s*(\d{1,4})\s*页/g,
  ]
  for (const pattern of patterns) {
    let match: RegExpExecArray | null
    while ((match = pattern.exec(text)) !== null) {
      const start = Number(match[1])
      const end = match[2] ? Number(match[2]) : start
      if (Number.isFinite(start) && Number.isFinite(end)) addPageRange(pages, start, end)
      if (pattern.lastIndex === match.index) pattern.lastIndex++
    }
  }
  return pages
}

function addPageRange(out: number[], start: number, end: number): void {
  const from = Math.min(start, end)
  const to = Math.max(start, end)
  if (to - from > 200) {
    out.push(from, to)
    return
  }
  for (let page = from; page <= to; page++) out.push(page)
}

function filterPages(pages: readonly number[], chapter: Chapter): number[] {
  return [...new Set(pages)]
    .filter(page => Number.isInteger(page) && page >= chapter.startPage && page <= chapter.endPage)
    .sort((left, right) => left - right)
}

/** Render the canonical label: `p.35`, `p.85–86`, `p.35 / p.37`. */
export function formatPageLabel(input: readonly number[]): string {
  const pages = [...new Set(input)].sort((left, right) => left - right)
  if (pages.length === 0) return 'p.?'
  const parts: string[] = []
  let start = pages[0] ?? 0
  let previous = start
  for (let index = 1; index <= pages.length; index++) {
    const current = pages[index]
    if (current !== undefined && current === previous + 1) {
      previous = current
      continue
    }
    parts.push(start === previous ? `p.${start}` : `p.${start}–${previous}`)
    if (current !== undefined) {
      start = current
      previous = current
    }
  }
  return parts.join(' / ')
}

function linesAppearInCorpus(code: string, corpus: string): boolean {
  for (const line of code.split('\n')) {
    const normalized = normalizeForMatch(line)
    if (normalized.length === 0) continue
    if (!corpus.includes(normalized)) return false
  }
  return true
}

function countCodeLines(code: string, language: string): number {
  let count = 0
  for (const line of code.split('\n')) {
    if (line.trim().length === 0) continue
    if (isCommentLine(line, language)) continue
    count++
  }
  return count
}

function isCommentLine(line: string, language: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (HASH_COMMENT_LANGUAGES.has(language)) return trimmed.startsWith('#')
  if (language === 'sql') {
    return trimmed.startsWith('--') || trimmed.startsWith('/*') || trimmed === '*/'
  }
  if (language === 'text') return false
  return trimmed.startsWith('//')
    || trimmed.startsWith('/*')
    || trimmed.startsWith('* ')
    || trimmed === '*/'
    || trimmed.startsWith('*/')
}

function normalizeNewlines(code: string): string {
  return code.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

/** A trailing newline always leaves a whitespace-only final logical line. */
function hasTrailingBlankLine(code: string): boolean {
  const lines = code.split('\n')
  return lines.length > 0 && (lines[lines.length - 1] ?? '').trim().length === 0
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

function questionKey(question: string): string {
  return question.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

function truncateText(value: string, max: number): string {
  if (value.length <= max) return value
  const cut = value.slice(0, max - 1)
  const boundary = Math.max(
    cut.lastIndexOf('。'),
    cut.lastIndexOf('！'),
    cut.lastIndexOf('？'),
    cut.lastIndexOf('. '),
    cut.lastIndexOf('; '),
    cut.lastIndexOf('，'),
  )
  return `${(boundary > max * 0.6 ? cut.slice(0, boundary + 1) : cut).trimEnd()}…`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function trimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}
