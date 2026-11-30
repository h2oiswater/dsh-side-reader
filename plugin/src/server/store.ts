/**
 * File-backed book store under `$DSH_HOME/pdf2card/`:
 *
 *   index.json      BookSummary[]
 *   books/<id>.json BookDetail
 *   books/<id>.pdf  original PDF bytes
 *
 * Every write is temp-file + rename, and index mutation is serialized on a
 * promise chain so concurrent imports cannot interleave their read-modify-write.
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { BookDetail, BookSummary, DetectionInfo } from '../shared/types.ts'
import { applyCuratedDecks, type CuratedDeck } from './curated.ts'
import { invalidBookId, Pdf2CardError } from './errors.ts'

/** Book ids are UUID v4 strings; the strict pattern also blocks path traversal. */
export const BOOK_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** `$DSH_HOME/pdf2card`, with `~/.dsh` as the fallback. */
export function resolveDataRoot(env: NodeJS.ProcessEnv = process.env): string {
  const home = env.DSH_HOME?.trim()
  return join(home && home.length > 0 ? home : join(homedir(), '.dsh'), 'pdf2card')
}

export function isValidBookId(id: string): boolean {
  return BOOK_ID_PATTERN.test(id)
}

/** Atomic replace: write a sibling temp file, then rename over the target. */
export async function writeFileAtomic(path: string, data: string | Uint8Array): Promise<void> {
  const directory = dirname(path)
  await mkdir(directory, { recursive: true })
  const temporary = join(directory, `.tmp-${process.pid}-${randomUUID()}`)
  try {
    await writeFile(temporary, data)
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const DETECTION_METHODS = new Set(['outline', 'font-size', 'inline-regex', 'fixed-pages'])
const DETECTION_CONFIDENCES = new Set(['high', 'medium', 'low'])
const LANGUAGES = new Set(['zh', 'en', 'other'])

function isDetectionInfo(value: unknown): value is DetectionInfo {
  if (!isRecord(value)) return false
  return typeof value.method === 'string' && DETECTION_METHODS.has(value.method)
    && typeof value.confidence === 'string' && DETECTION_CONFIDENCES.has(value.confidence)
}

/** Structural check before serving or indexing a book file. */
function isBookDetail(value: unknown): value is BookDetail {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || !isValidBookId(value.id)) return false
  if (typeof value.title !== 'string') return false
  if (typeof value.pageCount !== 'number' || typeof value.chapterCount !== 'number') return false
  if (typeof value.cardCount !== 'number' || typeof value.bytes !== 'number') return false
  if (typeof value.importedAt !== 'string') return false
  if (typeof value.language !== 'string' || !LANGUAGES.has(value.language)) return false
  if (!isDetectionInfo(value.detection)) return false
  if (!Array.isArray(value.chapters)) return false
  return value.chapters.every(chapter => isRecord(chapter)
    && typeof chapter.index === 'number'
    && typeof chapter.title === 'string'
    && typeof chapter.startPage === 'number'
    && typeof chapter.endPage === 'number'
    && Array.isArray(chapter.blocks)
    && Array.isArray(chapter.cards))
}

function corruptBook(id: string): Pdf2CardError {
  return new Pdf2CardError(500, 'corrupt-book', `Stored book ${id} is unreadable.`)
}

/** Structural check for a shelf row read back from index.json. */
function isBookSummary(value: unknown): value is BookSummary {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || !isValidBookId(value.id)) return false
  if (typeof value.title !== 'string') return false
  if (typeof value.pageCount !== 'number' || typeof value.chapterCount !== 'number') return false
  if (typeof value.cardCount !== 'number' || typeof value.bytes !== 'number') return false
  if (typeof value.importedAt !== 'string') return false
  if (typeof value.language !== 'string' || !LANGUAGES.has(value.language)) return false
  return isDetectionInfo(value.detection)
}

/** The shelf row for a full book. */
export function summarizeBook(detail: BookDetail): BookSummary {
  return {
    id: detail.id,
    title: detail.title,
    ...(detail.author === undefined ? {} : { author: detail.author }),
    pageCount: detail.pageCount,
    chapterCount: detail.chapterCount,
    cardCount: detail.cardCount,
    importedAt: detail.importedAt,
    bytes: detail.bytes,
    language: detail.language,
    detection: detail.detection,
  }
}

function byImportedAtDesc(left: BookSummary, right: BookSummary): number {
  return (Date.parse(right.importedAt) || 0) - (Date.parse(left.importedAt) || 0)
}

/** Index-backed store with rebuild recovery from the book files. */
export class Pdf2CardStore {
  readonly root: string
  readonly booksDir: string
  readonly indexPath: string
  #queue: Promise<unknown> = Promise.resolve()
  readonly #decks?: readonly CuratedDeck[]

  constructor(root: string = resolveDataRoot(), decks?: readonly CuratedDeck[]) {
    this.#decks = decks
    this.root = root
    this.booksDir = join(root, 'books')
    this.indexPath = join(root, 'index.json')
  }

  /** All shelf rows, newest import first. Rebuilds a missing/corrupt index. */
  list(): Promise<BookSummary[]> {
    return this.#serialize(() => this.#loadIndex())
  }

  /** One full book, or null when the id is unknown. Throws for invalid ids. */
  async get(id: string): Promise<BookDetail | null> {
    this.#assertId(id)
    let raw: string
    try {
      raw = await readFile(this.#bookPath(id), 'utf8')
    } catch (error) {
      if (isNotFound(error)) return null
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw corruptBook(id)
    }
    if (!isBookDetail(parsed) || parsed.id !== id) throw corruptBook(id)

    // Apply matching decks to already-imported books on open. A second open
    // keeps the persisted curated cards.
    const applied = applyCuratedDecks(parsed, this.#decks)
    if (!applied.changed) return parsed
    await this.update(applied.book)
    return applied.book
  }

  /** Persist the PDF, then the book JSON, then the shelf entry. */
  async save(detail: BookDetail, pdf: Uint8Array): Promise<void> {
    this.#assertId(detail.id)
    return this.#serialize(async () => {
      await writeFileAtomic(this.#pdfPath(detail.id), pdf)
      await this.#writeBookAndIndex(detail)
    })
  }

  /**
   * Rewrite one book JSON and its shelf row without touching the PDF bytes.
   * Used by migrations and card generation; writes stay on the serialized queue.
   */
  async update(detail: BookDetail): Promise<void> {
    this.#assertId(detail.id)
    return this.#serialize(() => this.#writeBookAndIndex(detail))
  }

  /** Remove PDF, book JSON, and the index row. Returns false when nothing existed. */
  async delete(id: string): Promise<boolean> {
    this.#assertId(id)
    return this.#serialize(async () => {
      const index = await this.#loadIndex()
      const listed = index.some(entry => entry.id === id)
      let files = false
      for (const path of [this.#bookPath(id), this.#pdfPath(id)]) {
        try {
          await rm(path)
          files = true
        } catch (error) {
          if (!isNotFound(error)) throw error
        }
      }
      if (!files && !listed) return false
      const next = index.filter(entry => entry.id !== id)
      await writeFileAtomic(this.indexPath, JSON.stringify(next))
      return true
    })
  }

  /** Write the book JSON and refresh its index row; caller holds the queue. */
  async #writeBookAndIndex(detail: BookDetail): Promise<void> {
    await writeFileAtomic(this.#bookPath(detail.id), JSON.stringify(detail))
    const index = await this.#loadIndex()
    const next = index.filter(entry => entry.id !== detail.id)
    next.push(summarizeBook(detail))
    next.sort(byImportedAtDesc)
    await writeFileAtomic(this.indexPath, JSON.stringify(next))
  }

  #bookPath(id: string): string {
    return join(this.booksDir, `${id}.json`)
  }

  #pdfPath(id: string): string {
    return join(this.booksDir, `${id}.pdf`)
  }

  #assertId(id: string): void {
    if (!isValidBookId(id)) throw invalidBookId()
  }

  #serialize<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(operation, operation)
    this.#queue = run.then(() => undefined, () => undefined)
    return run
  }

  async #loadIndex(): Promise<BookSummary[]> {
    try {
      const raw = await readFile(this.indexPath, 'utf8')
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        const rows: BookSummary[] = []
        for (const entry of parsed) {
          if (!isBookSummary(entry)) return this.#rebuildIndex()
          rows.push(entry)
        }
        return rows.sort(byImportedAtDesc)
      }
    } catch {
      // Missing, truncated, or non-array index: recover from the book files.
      return this.#rebuildIndex()
    }
    return this.#rebuildIndex()
  }

  /** Recreate index.json from the book files; unreadable files are skipped. */
  async #rebuildIndex(): Promise<BookSummary[]> {
    const rows: BookSummary[] = []
    let files: string[] = []
    try {
      files = await readdir(this.booksDir)
    } catch (error) {
      if (!isNotFound(error)) throw error
    }
    for (const file of files.sort()) {
      if (!file.endsWith('.json') || file.startsWith('.')) continue
      const id = file.slice(0, -'.json'.length)
      if (!isValidBookId(id)) continue
      try {
        const parsed: unknown = JSON.parse(await readFile(join(this.booksDir, file), 'utf8'))
        if (isBookDetail(parsed) && parsed.id === id) rows.push(summarizeBook(parsed))
      } catch {
        // A single damaged book must not take down the shelf.
      }
    }
    rows.sort(byImportedAtDesc)
    await writeFileAtomic(this.indexPath, JSON.stringify(rows))
    return rows
  }
}
