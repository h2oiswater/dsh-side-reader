/**
 * Chapter/section detection cascade, then assembly of reader blocks and cards.
 *
 * Cascade (first hit wins):
 *  1. PDF outline destinations (high confidence);
 *  2. heading font sizes classified by chapter/section regex (medium);
 *  3. inline `N.N` section numbers in body text (low);
 *  4. fixed page windows (low).
 * The chosen method and confidence are reported honestly on `DetectionInfo`.
 */

import type {
  Block, BookLanguage, Chapter, DetectionConfidence, DetectionInfo, DetectionMethod,
} from '../shared/types.ts'
import type { RawBlock } from './layout.ts'
import { buildCards, type CardSection } from './cards.ts'
import {
  chapterNumberFromTitle, cleanTitle, copyFor, countWords, isChapterHeadingText,
  isSectionHeadingText, joinText, parseSectionLabel,
} from './text.ts'
import type { OutlineEntry } from './outline.ts'

const FIXED_PAGE_WINDOW = 20
const INLINE_TOC_MATCH_LIMIT = 5
const INLINE_TITLE_LIMIT = 40
const INLINE_TITLE_PUNCTUATION = /[。！？；：，、.!?:;]/

/** One section boundary recovered from the document. */
export interface SectionPlan {
  num: string | null
  title: string
  startPage: number
  /** Exact block index when the boundary came from font/inline detection. */
  blockIndex?: number
}

/** One chapter boundary recovered from the document. */
export interface ChapterPlan {
  num: number | null
  title: string
  startPage: number
  endPage: number
  sections: SectionPlan[]
}

/** The complete cascade result. */
export interface DetectionResult {
  method: DetectionMethod
  confidence: DetectionConfidence
  warnings: string[]
  plans: ChapterPlan[]
}

export interface DetectInput {
  outline: readonly OutlineEntry[]
  blocks: readonly RawBlock[]
  pageCount: number
  language: BookLanguage
}

interface InlineSection {
  num: string
  title: string
  page: number
  blockIndex: number
}

const NON_CHAPTER_EN = /^(?:title page|copyright|contents|table of contents|index|cover|about the author|preface|foreword|acknowledg|bibliography|references|appendix|colophon|dedication|epigraph|glossary|summary of|also by|praise for|notes|endnotes|afterword)\b/i
const NON_CHAPTER_ZH = /^(?:封面|版权|目录|索引|扉页|书名页|内容简介|作者简介|前言|序言|附录|参考文献|致谢|后记)/

function isPlausibleChapterTitle(title: string): boolean {
  return !NON_CHAPTER_EN.test(title) && !NON_CHAPTER_ZH.test(title)
}

/** Strip markup-ish characters so two spellings of a heading compare equal. */
function normalize(text: string): string {
  return text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

function clampPage(page: number, pageCount: number): number {
  return Math.min(pageCount, Math.max(1, page))
}

/** Chapters from outline top-level entries, with sections from their children. */
function plansFromOutline(input: DetectInput): ChapterPlan[] | null {
  const { outline, pageCount } = input
  const top = outline
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.depth === 0 && entry.page !== null)
  if (top.length === 0) return null
  const numbered = top.filter(({ entry }) => chapterNumberFromTitle(entry.title) !== null)
  // Numbered chapters win; unnumbered top-level entries are used when the book
  // has no printed chapter numbers at all (e.g. prose books).
  const chosen = numbered.length >= 2
    ? numbered
    : top.filter(({ entry }) => isPlausibleChapterTitle(entry.title))
  if (chosen.length === 0) return null

  const plans: ChapterPlan[] = []
  for (const { entry, index } of chosen) {
    const startPage = clampPage(entry.page ?? 1, pageCount)
    const nextTop = top.find(candidate => candidate.index > index)
    const endPage = Math.max(startPage, clampPage((nextTop?.entry.page ?? pageCount + 1) - 1, pageCount))
    const sections: SectionPlan[] = []
    for (let cursor = index + 1; cursor < outline.length; cursor++) {
      const child = outline[cursor]
      if (!child) break
      if (child.depth === 0) break
      if (child.depth !== 1 || child.page === null) continue
      const page = clampPage(child.page, pageCount)
      if (page < startPage || page > endPage) continue
      const parsed = parseSectionLabel(child.title)
      sections.push({ num: parsed.num, title: parsed.title, startPage: page })
    }
    sections.sort((left, right) => left.startPage - right.startPage)
    plans.push({
      num: chapterNumberFromTitle(entry.title),
      title: cleanTitle(entry.title) || entry.title,
      startPage,
      endPage,
      sections,
    })
  }
  return plans
}

/**
 * Fill in a real chapter title when the outline entry is only a marker such as
 * `Chapter 4` / `第4章`: use the printed title heading on the same page.
 */
function pairOutlineTitles(plans: ChapterPlan[], blocks: readonly RawBlock[]): void {
  for (const plan of plans) {
    if (plan.num === null || cleanTitle(plan.title).length > 0) continue
    const parts: string[] = []
    for (const block of blocks) {
      if (block.page < plan.startPage) continue
      if (block.page > plan.startPage) break
      if (block.kind !== 'heading' || isSectionHeadingText(block.text)) continue
      if (isChapterHeadingText(block.text)) {
        if (chapterNumberFromTitle(block.text) === plan.num) {
          const remainder = cleanTitle(block.text)
          if (remainder.length > 0) parts.push(remainder)
        }
        continue
      }
      parts.push(block.text)
      if (parts.length >= 2) break
    }
    const merged = parts.reduce((left, right) => joinText(left, right), '')
    const title = cleanTitle(merged)
    if (title.length > 0 && title.length <= 120) plan.title = title
  }
}

/** Section plans from font-detected level-2 headings. */
function sectionsFromHeadingBlocks(blocks: readonly RawBlock[], startPage: number, endPage: number): SectionPlan[] {
  const plans: SectionPlan[] = []
  for (const [index, block] of blocks.entries()) {
    if (block.kind !== 'heading' || block.level !== 2) continue
    if (block.page < startPage || block.page > endPage) continue
    const parsed = parseSectionLabel(block.text)
    plans.push({ num: parsed.num, title: parsed.title, startPage: block.page, blockIndex: index })
  }
  plans.sort((left, right) => left.startPage - right.startPage)
  return plans
}

/** Inline heading title is the run before the first punctuation, if short enough. */
function inlineTitle(rest: string): string {
  const candidate = rest.slice(0, INLINE_TITLE_LIMIT)
  const match = candidate.search(INLINE_TITLE_PUNCTUATION)
  return match < 2 ? '' : candidate.slice(0, match).trim()
}

/** Inline `N.N` / `第N节` section markers at a paragraph start. */
function findInlineSections(blocks: readonly RawBlock[]): InlineSection[] {
  const matchesPerPage = new Map<number, number>()
  const sections: InlineSection[] = []
  for (const [index, block] of blocks.entries()) {
    if (block.kind !== 'para') continue
    const numbered = block.text.match(/^(\d{1,2}\.\d{1,2})\s*[.:、]?\s+(\S.*)$/)
    const cjk = numbered ? null : block.text.match(/^(第\s*[0-9一二三四五六七八九十百零〇]+\s*节)\s*[：:.\s]*(\S.*)$/)
    if (!numbered && !cjk) continue
    const num = (numbered?.[1] ?? cjk?.[1] ?? '').replace(/\s+/g, '')
    const rest = numbered?.[2] ?? cjk?.[2] ?? ''
    // `1.5 million people` is prose, not a heading: the run must look like a title.
    if (!/[\u3400-\u9fff]/.test(rest) && !/^[A-Z0-9"'“(]/.test(rest)) continue
    matchesPerPage.set(block.page, (matchesPerPage.get(block.page) ?? 0) + 1)
    sections.push({ num, title: inlineTitle(rest), page: block.page, blockIndex: index })
  }
  // A table of contents repeats the same markers dozens of times on one page.
  return sections.filter(section => (matchesPerPage.get(section.page) ?? 0) <= INLINE_TOC_MATCH_LIMIT)
}

function sectionsFromInline(inline: readonly InlineSection[], startPage: number, endPage: number): SectionPlan[] {
  const plans: SectionPlan[] = []
  for (const section of inline) {
    if (section.page < startPage || section.page > endPage) continue
    plans.push({ num: section.num, title: section.title, startPage: section.page, blockIndex: section.blockIndex })
  }
  plans.sort((left, right) => left.startPage - right.startPage)
  return plans
}

/** Chapter plans from font-size chapter headings. */
function plansFromHeadingBlocks(input: DetectInput): ChapterPlan[] | null {
  const { blocks, pageCount } = input
  const headings = blocks.filter(block => block.kind === 'heading' && block.level === 1)
  if (headings.length < 2) return null
  const inline = findInlineSections(blocks)
  const plans: ChapterPlan[] = []
  for (const [headingIndex, block] of headings.entries()) {
    const next = headings[headingIndex + 1]
    const startPage = block.page
    const endPage = next ? Math.max(startPage, next.page - 1) : pageCount
    let sections = sectionsFromHeadingBlocks(blocks, startPage, endPage)
    if (sections.length === 0) sections = sectionsFromInline(inline, startPage, endPage)
    plans.push({
      num: chapterNumberFromTitle(block.text),
      title: cleanTitle(block.text) || block.text,
      startPage,
      endPage,
      sections,
    })
  }
  return plans
}

/** Chapters and sections recovered purely from inline section markers. */
function plansFromInlineSections(input: DetectInput): ChapterPlan[] | null {
  const { blocks, pageCount, language } = input
  const inline = findInlineSections(blocks)
  if (inline.length < 3) return null
  const groups = new Map<string, InlineSection[]>()
  for (const section of inline) {
    const major = section.num.match(/^(\d{1,2})/)?.[1]
    if (!major) continue
    const bucket = groups.get(major)
    if (bucket) bucket.push(section)
    else groups.set(major, [section])
  }
  if (groups.size < 2) return null
  const copy = copyFor(language)
  const ordered = [...groups.entries()].sort((left, right) => (left[1][0]?.page ?? 0) - (right[1][0]?.page ?? 0))
  const plans: ChapterPlan[] = []
  for (const [groupIndex, [major, sections]] of ordered.entries()) {
    const num = Number(major)
    const startPage = sections[0]?.page ?? 1
    const nextGroup = ordered[groupIndex + 1]
    const endPage = nextGroup ? Math.max(startPage, (nextGroup[1][0]?.page ?? pageCount + 1) - 1) : pageCount
    const sectionPlans: SectionPlan[] = sections.map(section => ({
      num: section.num,
      title: section.title,
      startPage: section.page,
      blockIndex: section.blockIndex,
    }))
    plans.push({
      num: Number.isFinite(num) ? num : null,
      title: copy.chapterHeading(Number.isFinite(num) ? num : null),
      startPage,
      endPage,
      sections: sectionPlans,
    })
  }
  return plans
}

/** Last resort: fixed page windows, labelled as such. */
function plansFromFixedPages(pageCount: number, language: BookLanguage): ChapterPlan[] {
  const copy = copyFor(language)
  const plans: ChapterPlan[] = []
  for (let startPage = 1; startPage <= pageCount; startPage += FIXED_PAGE_WINDOW) {
    const endPage = Math.min(pageCount, startPage + FIXED_PAGE_WINDOW - 1)
    plans.push({ num: null, title: copy.pagesRange(startPage, endPage), startPage, endPage, sections: [] })
  }
  return plans
}

/** Run the cascade and label the result with its method and confidence. */
export function detectChapters(input: DetectInput): DetectionResult {
  const outlinePlans = plansFromOutline(input)
  if (outlinePlans) {
    pairOutlineTitles(outlinePlans, input.blocks)
    return { method: 'outline', confidence: 'high', warnings: [], plans: outlinePlans }
  }
  const headingPlans = plansFromHeadingBlocks(input)
  if (headingPlans) return { method: 'font-size', confidence: 'medium', warnings: [], plans: headingPlans }
  const inlinePlans = plansFromInlineSections(input)
  if (inlinePlans) return { method: 'inline-regex', confidence: 'low', warnings: [], plans: inlinePlans }
  return { method: 'fixed-pages', confidence: 'low', warnings: [], plans: plansFromFixedPages(input.pageCount, input.language) }
}

/** Find the block where a chapter/section starts, preferring a titled heading. */
function findAnchor(blocks: readonly RawBlock[], from: number, page: number, title: string, num: number | null, language: BookLanguage): number {
  const wanted = normalize(title)
  const minTitleLength = language === 'zh' ? 2 : 4
  const candidates: number[] = []
  let firstOnPage = -1
  for (let index = from; index < blocks.length; index++) {
    const block = blocks[index]
    if (!block) break
    if (block.page < page) continue
    if (block.page > page) break
    if (firstOnPage < 0) firstOnPage = index
    candidates.push(index)
  }
  if (candidates.length > 0) {
    if (wanted.length >= minTitleLength) {
      for (const index of candidates) {
        const block = blocks[index]
        if (block?.kind === 'heading' && normalize(block.text).includes(wanted)) return index
      }
    }
    if (num !== null) {
      for (const index of candidates) {
        const block = blocks[index]
        if (block?.kind === 'heading' && chapterNumberFromTitle(block.text) === num) return index
      }
    }
    for (const index of candidates) if (blocks[index]?.kind === 'heading') return index
    return firstOnPage
  }
  for (let index = from; index < blocks.length; index++) {
    const block = blocks[index]
    if (block && block.page > page) return index
  }
  return blocks.length
}

function toBlock(block: RawBlock): Block {
  if (block.kind === 'heading' && (block.level === 1 || block.level === 2)) {
    return { kind: 'heading', page: block.page, text: block.text, level: block.level }
  }
  return { kind: 'para', page: block.page, text: block.text }
}

/**
 * Make sure the chapter slice starts with its level-1 heading, merging the
 * printed title line when it was not already paired by `classifyHeadings`.
 */
function ensureChapterHeading(chapterBlocks: RawBlock[], plan: ChapterPlan): number {
  let headingIndex = -1
  for (let index = 0; index < Math.min(chapterBlocks.length, 4); index++) {
    const block = chapterBlocks[index]
    if (block?.kind === 'heading') {
      headingIndex = index
      break
    }
  }
  const title = normalize(plan.title)
  if (headingIndex < 0) {
    chapterBlocks.unshift({ kind: 'heading', page: plan.startPage, text: plan.title, size: 0, level: 1 })
    return 0
  }
  const heading = chapterBlocks[headingIndex]
  if (!heading) return 0
  if (isSectionHeadingText(heading.text) && !isChapterHeadingText(heading.text)) {
    chapterBlocks.unshift({ kind: 'heading', page: plan.startPage, text: plan.title, size: 0, level: 1 })
    return 0
  }
  let merged = heading.text
  let mergedText = normalize(merged)
  for (let index = headingIndex + 1; index < Math.min(chapterBlocks.length, headingIndex + 4); index++) {
    const candidate = chapterBlocks[index]
    if (!candidate || candidate.kind !== 'heading' || candidate.page !== plan.startPage) continue
    const candidateText = normalize(candidate.text)
    if (candidateText.length === 0) continue
    const combined = mergedText + candidateText
    // Merge only a continuation that moves the printed heading toward the
    // outline title; keep the printed text when the outline title is longer.
    const extendsTitle = title.length > 0
      && (title === combined || title.startsWith(combined) || combined.startsWith(title)
        || title.includes(combined) || title.includes(candidateText))
    if (!extendsTitle) continue
    merged = joinText(merged, candidate.text)
    mergedText = combined
    chapterBlocks.splice(index, 1)
    index--
    if (title.length > 0 && mergedText.includes(title)) break
  }
  heading.text = merged
  heading.level = 1
  return headingIndex
}

function sectionLabel(section: SectionPlan, synthesized: boolean): string | null {
  if (synthesized) return null
  if (section.num && section.title && section.title !== section.num) return `${section.num} ${section.title}`
  return section.num ?? (section.title || null)
}

/** Assemble the public `Chapter[]` with reading blocks and generated cards. */
export function assembleChapters(
  plans: readonly ChapterPlan[],
  blocks: readonly RawBlock[],
  pageCount: number,
  language: BookLanguage,
): Chapter[] {
  const anchors: number[] = []
  let cursor = 0
  for (const plan of plans) {
    const found = findAnchor(blocks, cursor, plan.startPage, plan.title, plan.num, language)
    const anchor = Math.max(cursor, Math.min(found, blocks.length))
    anchors.push(anchor)
    cursor = Math.min(anchor + 1, blocks.length)
  }

  const chapters: Chapter[] = []
  for (const [chapterIndex, plan] of plans.entries()) {
    const anchor = anchors[chapterIndex] ?? blocks.length
    const nextAnchor = anchors[chapterIndex + 1] ?? blocks.length
    let end = nextAnchor
    for (let index = anchor; index < Math.min(nextAnchor, blocks.length); index++) {
      const block = blocks[index]
      if (block && block.page > plan.endPage) {
        end = Math.min(end, index)
        break
      }
    }
    const chapterBlocks = blocks.slice(anchor, Math.max(anchor, end))
    const headingIndex = ensureChapterHeading(chapterBlocks, plan)

    const synthesized = plan.sections.length === 0
    const sectionPlans: SectionPlan[] = synthesized
      ? [{ num: null, title: plan.title, startPage: plan.startPage }]
      : [...plan.sections]

    const sectionAnchors: number[] = []
    let from = headingIndex + 1
    for (const section of sectionPlans) {
      let found = -1
      if (section.blockIndex !== undefined) {
        const target = blocks[section.blockIndex]
        found = target ? chapterBlocks.indexOf(target) : -1
      }
      if (found < from) found = findAnchor(chapterBlocks, from, section.startPage, section.title, null, language)
      found = Math.max(from, Math.min(found, chapterBlocks.length))
      sectionAnchors.push(found)
      from = found + 1
    }

    if (!synthesized) {
      for (const [sectionIndex] of sectionPlans.entries()) {
        const first = chapterBlocks[sectionAnchors[sectionIndex] ?? chapterBlocks.length]
        if (first && first.kind === 'heading' && first.level !== 1) first.level = 2
      }
    }

    const exportedBlocks = chapterBlocks.map(toBlock)
    const wordCount = exportedBlocks
      .filter((block): block is Block & { kind: 'para' } => block.kind === 'para')
      .reduce((sum, block) => sum + countWords(block.text, language), 0)

    const cardSections: CardSection[] = sectionPlans.map((section, sectionIndex) => {
      const start = sectionAnchors[sectionIndex] ?? chapterBlocks.length
      const stop = sectionAnchors[sectionIndex + 1] ?? chapterBlocks.length
      return {
        label: sectionLabel(section, synthesized),
        title: section.title,
        blocks: chapterBlocks.slice(start, Math.max(start, stop)).map(toBlock),
      }
    })
    const cards = cardSections.flatMap((section, sectionIndex) => buildCards(section, chapterIndex + 1, sectionIndex + 1, language))

    chapters.push({
      index: chapterIndex + 1,
      num: plan.num,
      title: plan.title,
      startPage: plan.startPage,
      endPage: Math.min(plan.endPage, pageCount),
      wordCount,
      blocks: exportedBlocks,
      cards,
    })
  }
  return chapters
}

/** Localized caveats about how the chapter split was obtained. */
export function detectionWarnings(result: DetectionResult, language: BookLanguage): string[] {
  const copy = copyFor(language)
  const warnings: string[] = []
  if (result.method === 'outline') warnings.push(copy.warnings.outline)
  if (result.method === 'font-size') warnings.push(copy.warnings.fontSize)
  if (result.method === 'inline-regex') warnings.push(copy.warnings.inline)
  if (result.method === 'fixed-pages') warnings.push(copy.warnings.fixedPages(FIXED_PAGE_WINDOW))
  if (result.plans.some(plan => plan.sections.length === 0)) warnings.push(copy.warnings.chapterWithoutSections)
  return warnings
}

/** Build the public detection record once the cascade has run. */
export function detectionInfo(result: DetectionResult, language: BookLanguage, extraWarnings: readonly string[] = []): DetectionInfo {
  return {
    method: result.method,
    confidence: result.confidence,
    warnings: [...detectionWarnings(result, language), ...extraWarnings],
  }
}
