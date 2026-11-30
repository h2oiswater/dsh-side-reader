/**
 * pdfjs-dist bootstrap for the legacy Node build.
 *
 * pdfjs is loaded through `createRequire` + `pathToFileURL` so the bundle keeps
 * the package external and the cmaps/standard fonts resolve next to it. The
 * v6 API has no `doc.destroy`; disposal goes through the loading task.
 */

import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Pdf2CardError, messageOf } from './errors.ts'

/** The subset of a pdfjs text item this parser reads. */
export interface PdfTextItem {
  str: string
  hasEOL?: boolean
  transform?: number[]
  fontName?: string
  width?: number
}

/** The subset of a pdfjs page this parser reads. */
export interface PdfPage {
  view: number[]
  getTextContent(): Promise<{ items: PdfTextItem[] }>
  cleanup(): void
}

/** One outline node as pdfjs returns it. */
export interface PdfOutlineNode {
  title: string
  dest: string | unknown[] | null
  items?: PdfOutlineNode[]
}

/** The subset of a pdfjs document this parser reads. */
export interface PdfDocument {
  numPages: number
  getPage(pageNumber: number): Promise<PdfPage>
  getOutline(): Promise<PdfOutlineNode[] | null>
  getDestination(name: string): Promise<unknown[] | null>
  getPageIndex(ref: unknown): Promise<number>
  getMetadata(): Promise<{ info?: Record<string, unknown> }>
}

interface PdfLoadingTask {
  promise: Promise<PdfDocument>
  destroy(): Promise<void>
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string }
  getDocument(options: Record<string, unknown>): PdfLoadingTask
}

let modulePromise: Promise<PdfJsModule> | undefined
let packageRootPromise: Promise<string> | undefined

/** Absolute path of the installed pdfjs-dist package, resolved once. */
function resolvePackageRoot(): Promise<string> {
  packageRootPromise ??= Promise.resolve().then(() => {
    const require = createRequire(import.meta.url)
    return dirname(require.resolve('pdfjs-dist/package.json'))
  })
  return packageRootPromise
}

function toDirectoryPath(path: string): string {
  return path.endsWith('/') ? path : `${path}/`
}

/** Resolve and import the vendored legacy build exactly once per process. */
export async function loadPdfJs(): Promise<PdfJsModule> {
  modulePromise ??= (async () => {
    const root = await resolvePackageRoot()
    const pdfjs = await import(pathToFileURL(join(root, 'legacy/build/pdf.mjs')).href) as PdfJsModule
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(join(root, 'legacy/build/pdf.worker.mjs')).href
    return pdfjs
  })()
  return modulePromise
}

/**
 * CMap and standard-font directories for offline CJK extraction.
 *
 * These are plain filesystem paths, not `file://` URLs: pdfjs v6's Node binary
 * data factory calls `fs.readFile(url)` with the string, which rejects a URL
 * string. Passing file URLs silently broke CJK glyph translation in testing.
 */
async function assetPaths(): Promise<{ cMapUrl: string; standardFontDataUrl: string }> {
  const root = await resolvePackageRoot()
  return {
    cMapUrl: toDirectoryPath(join(root, 'cmaps')),
    standardFontDataUrl: toDirectoryPath(join(root, 'standard_fonts')),
  }
}

export interface OpenedPdf {
  doc: PdfDocument
  dispose: () => Promise<void>
}

/**
 * Open a PDF held in memory. The caller must pass a private copy: pdfjs
 * transfers `data.buffer` to its worker, detaching the original ArrayBuffer.
 */
export async function openPdfDocument(data: Uint8Array): Promise<OpenedPdf> {
  const pdfjs = await loadPdfJs()
  const assets = await assetPaths()
  const task = pdfjs.getDocument({
    data,
    cMapUrl: assets.cMapUrl,
    cMapPacked: true,
    standardFontDataUrl: assets.standardFontDataUrl,
    isEvalSupported: false,
  })
  try {
    const doc = await task.promise
    return {
      doc,
      dispose: async () => {
        await task.destroy()
      },
    }
  } catch (error) {
    await task.destroy().catch(() => {})
    if (error instanceof Pdf2CardError) throw error
    const name = error instanceof Error ? error.name : ''
    if (name === 'PasswordException') {
      throw new Pdf2CardError(422, 'encrypted-pdf', 'This PDF is password protected and cannot be imported.')
    }
    throw new Pdf2CardError(422, 'invalid-pdf', `Could not read this PDF: ${messageOf(error)}`)
  }
}

/** Read embedded Title/Author metadata, tolerating malformed or encrypted documents. */
export async function readMetadata(doc: PdfDocument): Promise<{ title?: string; author?: string }> {
  try {
    const metadata = await doc.getMetadata()
    const info = metadata.info ?? {}
    const title = typeof info.Title === 'string' ? info.Title.trim() : ''
    const author = typeof info.Author === 'string' ? info.Author.trim() : ''
    return {
      ...(title ? { title } : {}),
      ...(author ? { author } : {}),
    }
  } catch {
    return {}
  }
}
