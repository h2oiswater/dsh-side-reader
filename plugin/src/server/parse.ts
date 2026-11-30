/**
 * Parse a PDF held in memory into the shared `BookDetail` contract.
 *
 * Pipeline: pages → lines → blocks → outline/font/inline/fixed chapter split →
 * cards. No network access and no DSH runtime imports.
 */

import type { BookDetail, BookLanguage, Chapter, DetectionInfo } from '../shared/types.ts'
import { bodyFontSize, bodyLeading, buildBlocks, classifyHeadings, hasTextLayer, linesFromItems, pageText, runningEdgeTexts } from './layout.ts'
import type { RawPage } from './layout.ts'
import { detectChapters, detectionInfo, assembleChapters } from './chapters.ts'
import { applyCuratedDecks } from './curated.ts'
import { Pdf2CardError } from './errors.ts'
import { resolveOutline } from './outline.ts'
import { openPdfDocument, readMetadata } from './pdf.ts'
import { copyFor, detectLanguage } from './text.ts'

/** Hard page cap so one import cannot pin the host process for minutes. */
export const MAX_PAGES = 1500

export interface ParseOptions {
  /** Original filename, used as the title when the PDF carries no metadata. */
  filename?: string
  maxPages?: number
  onProgress?: (page: number, total: number) => void
}

export interface ParsedPdf {
  title: string
  author?: string
  pageCount: number
  language: BookLanguage
  detection: DetectionInfo
  chapters: Chapter[]
  cardCount: number
  /** Wall-clock parse duration in milliseconds, for host logging. */
  parseMs: number
}

function titleFromFilename(filename: string | undefined): string {
  if (!filename) return ''
  const base = filename.split(/[\\/]/).pop() ?? filename
  return base.replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim().slice(0, 200)
}

/**
 * Extract and structure one PDF.
 * @param source - the raw PDF bytes; this function copies them because pdfjs
 *   transfers the backing ArrayBuffer to its worker.
 */
export async function parsePdf(source: Uint8Array, options: ParseOptions = {}): Promise<ParsedPdf> {
  const started = performance.now()
  const maxPages = options.maxPages ?? MAX_PAGES
  const opened = await openPdfDocument(new Uint8Array(source))
  try {
    const { doc } = opened
    if (doc.numPages > maxPages) {
      throw new Pdf2CardError(422, 'page-limit', `This PDF has ${doc.numPages} pages; the limit is ${maxPages}.`)
    }
    const pages: RawPage[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      pages.push({
        page: pageNumber,
        width: page.view[2] ?? 0,
        height: page.view[3] ?? 0,
        lines: linesFromItems(content.items),
      })
      page.cleanup()
      options.onProgress?.(pageNumber, doc.numPages)
    }
    if (!hasTextLayer(pages)) {
      throw new Pdf2CardError(
        422,
        'scanned-pdf',
        'This PDF has no text layer (it looks like a scan), so chapters cannot be read. OCR is not supported yet.',
      )
    }

    const language = detectLanguage(pageText(pages))
    const copy = copyFor(language)
    const metadata = await readMetadata(doc)
    const warnings: string[] = []
    if (!metadata.title) warnings.push(copy.warnings.titleFromFilename)

    const noisy = runningEdgeTexts(pages)
    if (noisy.size > 0) warnings.push(copy.warnings.headersRemoved)

    const bodySize = bodyFontSize(pages)
    const blocks = buildBlocks(pages, bodySize, bodyLeading(pages, bodySize), noisy)
    classifyHeadings(blocks)

    const outline = await resolveOutline(doc)
    const detection = detectChapters({ outline, blocks, pageCount: doc.numPages, language })
    const assembledChapters = assembleChapters(detection.plans, blocks, doc.numPages, language)
    const title = metadata.title || titleFromFilename(options.filename) || 'Untitled PDF'

    // Curated decks are attached to the constructed chapter list before the card
    // count is derived, so an import already reports the rich deck's cards.
    const curated = applyCuratedDecks({
      title,
      ...(metadata.author ? { author: metadata.author } : {}),
      detection: detectionInfo(detection, language, warnings),
      chapters: assembledChapters,
      cardCount: assembledChapters.reduce((sum, chapter) => sum + chapter.cards.length, 0),
    })

    return {
      title,
      ...(metadata.author ? { author: metadata.author } : {}),
      pageCount: doc.numPages,
      language,
      detection: curated.book.detection,
      chapters: curated.book.chapters,
      cardCount: curated.book.cardCount,
      parseMs: Math.round(performance.now() - started),
    }
  } finally {
    await opened.dispose()
  }
}

/** Map a parse result onto the stored/served book contract. */
export function createBookDetail(
  parsed: ParsedPdf,
  options: { id: string; bytes: number; importedAt?: string },
): BookDetail {
  return {
    id: options.id,
    title: parsed.title,
    ...(parsed.author === undefined ? {} : { author: parsed.author }),
    pageCount: parsed.pageCount,
    chapterCount: parsed.chapters.length,
    cardCount: parsed.cardCount,
    importedAt: options.importedAt ?? new Date().toISOString(),
    bytes: options.bytes,
    language: parsed.language,
    detection: parsed.detection,
    chapters: parsed.chapters,
  }
}
