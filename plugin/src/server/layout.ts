/**
 * Page → line → block reconstruction, faithful to the PDF text layer.
 *
 * Rules taken from the environment report and measurements on this machine:
 * - iterate every text item and break on `hasEOL`, including empty strings;
 * - rejoin runs that share a baseline but were flagged as separate lines (CJK
 *   typesetting splits one visual line into several text-showing operations);
 * - never synthesize spaces from x-gaps, only from the line/paragraph join;
 * - merge lines into a paragraph while the vertical gap stays near the body
 *   leading (falling back to 1.7em when the document has no clear leading);
 * - drop running headers/footers and lone page numbers.
 */

import { isCjkBoundary, isChapterHeadingText, isSectionHeadingText, joinText } from './text.ts'
import type { PdfTextItem } from './pdf.ts'

/** One visual line with the style facts chapter detection needs. */
export interface RawLine {
  text: string
  size: number
  font: string
  x: number
  y: number
}

/** All lines of one PDF page. */
export interface RawPage {
  page: number
  width: number
  height: number
  lines: RawLine[]
}

/** A pre-classification block; `level` becomes 1/2 once a heading is recognized. */
export interface RawBlock {
  kind: 'heading' | 'para'
  page: number
  text: string
  size: number
  level: 0 | 1 | 2
  /** Set when a wrapped heading continuation was merged into this block. */
  consumed?: boolean
}

/** Height of the header/footer bands used for running-text removal. */
const EDGE_BAND = 60
const FOOTER_BAND = 65
const HEADING_SCALE = 1.1
const MAX_HEADING_LENGTH = 80

interface LineRun extends RawLine {
  /** Right edge of the run, used only to rejoin split visual lines. */
  endX: number
}

/**
 * Break text items into lines where pdfjs flags an end of line. CJK PDFs often
 * split one visual line into several runs (each ending with `hasEOL`), so runs
 * sharing a baseline and horizontally adjacent are rejoined without inventing
 * a space.
 */
export function linesFromItems(items: readonly PdfTextItem[]): RawLine[] {
  const groups: PdfTextItem[][] = []
  let current: PdfTextItem[] = []
  for (const item of items) {
    current.push(item)
    if (item.hasEOL === true) {
      groups.push(current)
      current = []
    }
  }
  if (current.length > 0) groups.push(current)

  const runs: LineRun[] = []
  for (const group of groups) {
    const visible = group.filter(item => typeof item.str === 'string' && item.str.trim() !== '')
    if (visible.length === 0) continue
    const first = visible[0]
    if (!first) continue
    const text = group.map(item => (typeof item.str === 'string' ? item.str : '')).join('').trim()
    if (!text) continue
    const sizes = visible.map(item => Math.abs(item.transform?.[0] ?? 0)).filter(size => size > 0)
    const endX = Math.max(...visible.map(item => (item.transform?.[4] ?? 0) + (item.width ?? 0)))
    runs.push({
      text,
      size: sizes.length > 0 ? Math.max(...sizes) : 0,
      font: first.fontName ?? '',
      x: first.transform?.[4] ?? 0,
      y: first.transform?.[5] ?? 0,
      endX,
    })
  }

  const lines: LineRun[] = []
  for (const run of runs) {
    const previous = lines[lines.length - 1]
    if (previous && Math.abs(previous.y - run.y) < 0.75
      && run.x >= previous.x - previous.size
      && run.x <= previous.endX + previous.size * 1.5) {
      previous.text += run.text
      previous.endX = Math.max(previous.endX, run.endX)
      continue
    }
    lines.push(run)
  }
  return lines
}

/** Char-weighted modal font size: the body text size for this document. */
export function bodyFontSize(pages: readonly RawPage[]): number {
  const weights = new Map<string, number>()
  for (const page of pages) {
    for (const line of page.lines) {
      const key = line.size.toFixed(2)
      weights.set(key, (weights.get(key) ?? 0) + line.text.length)
    }
  }
  let best = ''
  let bestWeight = 0
  for (const [size, weight] of weights) {
    if (weight > bestWeight) {
      best = size
      bestWeight = weight
    }
  }
  const size = Number.parseFloat(best)
  return Number.isFinite(size) && size > 0 ? size : 12
}

function isBodySize(size: number, bodySize: number): boolean {
  return size >= bodySize * 0.9 && size <= bodySize * 1.1
}

/**
 * Modal vertical distance between consecutive body lines, rounded to 0.5pt.
 * Paragraph gaps are then measured against this leading instead of the font
 * size: CJK typesetting often uses leading well above 1.7em.
 */
export function bodyLeading(pages: readonly RawPage[], bodySize: number): number {
  const counts = new Map<number, number>()
  for (const page of pages) {
    for (let index = 1; index < page.lines.length; index++) {
      const previous = page.lines[index - 1]
      const line = page.lines[index]
      if (!previous || !line) continue
      if (!isBodySize(previous.size, bodySize) || !isBodySize(line.size, bodySize)) continue
      const gap = previous.y - line.y
      if (gap <= 0 || gap > bodySize * 4) continue
      const key = Math.round(gap * 2) / 2
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  let best = 0
  let bestCount = 0
  for (const [gap, count] of counts) {
    if (count > bestCount) {
      best = gap
      bestCount = count
    }
  }
  return best
}

/** Text repeated in the header/footer band across many pages. */
export function runningEdgeTexts(pages: readonly RawPage[]): Set<string> {
  const counts = new Map<string, number>()
  for (const page of pages) {
    for (const line of page.lines) {
      if (line.y > page.height - EDGE_BAND || line.y < FOOTER_BAND) {
        counts.set(line.text, (counts.get(line.text) ?? 0) + 1)
      }
    }
  }
  const threshold = Math.max(3, Math.floor(pages.length * 0.15))
  const noisy = new Set<string>()
  for (const [text, count] of counts) if (count > threshold) noisy.add(text)
  return noisy
}

function isLonePageNumber(text: string): boolean {
  return /^(?:[-–—·•]\s*)?(?:\d{1,4}|[ivxlcdm]{1,7})(?:\s*[-–—·•])?$/i.test(text)
}

function isDecoration(line: RawLine, page: RawPage): boolean {
  const inBand = line.y > page.height - EDGE_BAND || line.y < FOOTER_BAND
  return inBand && isLonePageNumber(line.text)
}

function isHeadingLine(line: RawLine, bodySize: number): boolean {
  return line.size >= bodySize * HEADING_SCALE && line.text.length <= MAX_HEADING_LENGTH
}

/** Concatenate one line onto a paragraph, honoring CJK spacing and hyphen repair. */
function joinLine(text: string, line: RawLine): string {
  const previous = [...text].at(-1) ?? ''
  const next = [...line.text][0] ?? ''
  if (isCjkBoundary(previous) || isCjkBoundary(next)) return text + line.text
  return joinText(text, line.text)
}

/**
 * Build reading-order blocks. Paragraphs never cross a page boundary, which
 * keeps every block's `page` exact for the reader.
 */
export function buildBlocks(pages: readonly RawPage[], bodySize: number, leading: number, noisy: ReadonlySet<string>): RawBlock[] {
  const blocks: RawBlock[] = []
  for (const page of pages) {
    let paragraph: RawBlock | null = null
    let previous: RawLine | null = null
    for (const line of page.lines) {
      if (noisy.has(line.text) || isDecoration(line, page)) continue
      if (isHeadingLine(line, bodySize)) {
        blocks.push({ kind: 'heading', page: page.page, text: line.text, size: line.size, level: 0 })
        paragraph = null
        previous = null
        continue
      }
      const gap = previous === null ? Number.POSITIVE_INFINITY : previous.y - line.y
      const breakGap = leading > 0 ? leading * 1.1 : line.size * 1.7
      if (paragraph === null || gap > breakGap) {
        paragraph = { kind: 'para', page: page.page, text: line.text, size: line.size, level: 0 }
        blocks.push(paragraph)
      } else {
        paragraph.text = joinLine(paragraph.text, line)
      }
      previous = line
    }
  }
  for (const block of blocks) {
    block.text = block.text.replace(/\s+/g, ' ')
      .replace(/([A-Za-z0-9])- (?=[a-z])/g, '$1')
      .trim()
  }
  return blocks.filter(block => block.text !== '')
}

/**
 * Classify font-size headings with the chapter/section regexes, then pair a
 * printed `Chapter N` line with its title line and wrapped section headings.
 */
export function classifyHeadings(blocks: RawBlock[]): void {
  for (const block of blocks) {
    if (block.kind !== 'heading') continue
    if (isChapterHeadingText(block.text)) block.level = 1
    else if (isSectionHeadingText(block.text)) block.level = 2
    else block.level = 0
  }
  for (let index = 0; index < blocks.length - 1; index++) {
    const block = blocks[index]
    const next = blocks[index + 1]
    if (!block || !next) continue
    if (block.kind !== 'heading' || next.kind !== 'heading') continue
    if (block.level === 0 || next.level !== 0) continue
    if (next.page !== block.page || Math.abs(next.size - block.size) >= 1) continue
    // A chapter/section label followed by its title line at the same size.
    block.text = joinText(block.text, next.text)
    next.consumed = true
  }
  for (let index = blocks.length - 1; index >= 0; index--) {
    if (blocks[index]?.consumed === true) blocks.splice(index, 1)
  }
}

/** All visible text, used for language detection and the scanned-PDF check. */
export function pageText(pages: readonly RawPage[]): string {
  return pages.map(page => page.lines.map(line => line.text).join('\n')).join('\n')
}

export function hasTextLayer(pages: readonly RawPage[]): boolean {
  return pages.some(page => page.lines.some(line => line.text.trim() !== ''))
}
