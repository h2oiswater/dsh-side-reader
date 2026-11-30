/** Flatten the PDF outline into document order with resolved 1-based page numbers. */

import type { PdfDocument, PdfOutlineNode } from './pdf.ts'

/** One outline entry with its nesting depth (0 = top level) and resolved page. */
export interface OutlineEntry {
  title: string
  depth: number
  /** 1-based PDF page, or null when the destination could not be resolved. */
  page: number | null
}

async function resolveDestinationPage(doc: PdfDocument, destination: string | unknown[] | null): Promise<number | null> {
  try {
    const resolved = typeof destination === 'string'
      ? await doc.getDestination(destination)
      : destination
    if (!Array.isArray(resolved) || resolved.length === 0) return null
    const target = resolved[0]
    if (typeof target === 'number') return Math.round(target) + 1
    if (typeof target !== 'object' || target === null) return null
    const index = await doc.getPageIndex(target)
    return typeof index === 'number' ? index + 1 : null
  } catch {
    return null
  }
}

/** Depth-first flatten so chapter entries are followed by their own sections. */
export async function resolveOutline(doc: PdfDocument): Promise<OutlineEntry[]> {
  const outline = await doc.getOutline().catch(() => null)
  if (!outline || outline.length === 0) return []
  const entries: OutlineEntry[] = []
  const visit = async (nodes: readonly PdfOutlineNode[], depth: number): Promise<void> => {
    for (const node of nodes) {
      const title = typeof node.title === 'string' ? node.title.trim() : ''
      if (title) entries.push({ title, depth, page: await resolveDestinationPage(doc, node.dest) })
      if (node.items && node.items.length > 0) await visit(node.items, depth + 1)
    }
  }
  await visit(outline, 0)
  return entries
}
