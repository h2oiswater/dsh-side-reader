/**
 * Curated rich-card ingestion.
 *
 * The bundled deck list uses the snake_case shape. This module converts decks
 * into the shared `Card`/`RichCard` contract and attaches them to a parsed or
 * stored book.
 *
 * Attachment is deliberately conservative:
 *  - the book must match the deck's title or author;
 *  - the chapter must carry the deck's printed number and overlap its page range;
 *  - cards are replaced only when the chapter is empty or entirely `auto`.
 *
 * `curated`/`llm` cards are never overwritten, so applying twice is a no-op.
 */

import type {
  BackToBook, BookDetail, Card, CardTag, Chapter, DetectionInfo, NewExample, OfficialCode, RichCard,
} from '../shared/types.ts'
// JSON is inlined by esbuild; Node loads it with the required import attribute.
import curatedDecksJson from '../shared/curated-decks.json' with { type: 'json' }

/* -------------------------------------------------------------------------- */
/* Reference deck shape (snake_case, exactly as committed in the JSON file).   */

interface ReferencePageRange {
  start: number
  end: number
  label: string
}

interface ReferenceBook {
  title: string
  author: string
  edition?: string
  language?: string
}

interface ReferenceChapter {
  number: number
  title: string
  pdf_pages: ReferencePageRange
}

interface ReferenceOfficialCode {
  caption: string
  language: string
  languages?: string[]
  page: string
  pages: number[]
  figure?: string | null
  section_label?: string | null
  provenance: OfficialCode['provenance']
  provenance_label: OfficialCode['provenanceLabel']
  transcribed_from?: OfficialCode['transcribedFrom'] | null
  source_note: string
  code: string
  line_count: number
  note?: string | null
}

interface ReferenceNewExample {
  caption: string
  language: string
  languages?: string[]
  source_note: string
  code: string
  line_count: number
  focus?: string | null
  prose: string
  page?: string | null
  pages?: number[]
  note?: string | null
}

interface ReferenceBackToBook {
  text: string
  sections: string[]
  sections_label?: string | null
  pages: number[]
}

interface ReferenceCard {
  num: string
  nav: string
  tag: CardTag
  question: string
  card_face: string
  expansion: string
  book_example: string
  official_code?: ReferenceOfficialCode
  new_example?: ReferenceNewExample
  recall: string
  back_to_book: ReferenceBackToBook
}

interface ReferenceDeck {
  id: string
  book: ReferenceBook
  chapter: ReferenceChapter
  cards: ReferenceCard[]
}

interface ReferenceDecksFile {
  decks: ReferenceDeck[]
}

// Bundled JSON is trusted at the module boundary.
const referenceDecks = curatedDecksJson as ReferenceDecksFile

/* -------------------------------------------------------------------------- */
/* Converted decks, exported for tests and for future UI tooling.             */

/** A curated deck converted to the plugin's card contract. */
export interface CuratedDeck {
  id: string
  book: { title: string; author: string }
  chapter: { number: number; title: string; startPage: number; endPage: number }
  cards: Card[]
}

/** The subset of a book that attachment needs. `BookDetail` satisfies this. */
export interface CuratedBookLike {
  title: string
  author?: string
  detection: DetectionInfo
  chapters: Chapter[]
  cardCount: number
}

export interface CuratedApplyResult<T> {
  book: T
  changed: boolean
}

/* -------------------------------------------------------------------------- */
/* Small mapping helpers.                                                     */

function sortedUniquePages(pages: readonly number[] | undefined): number[] {
  return [...new Set(pages ?? [])].sort((left, right) => left - right)
}

/** True for a non-null/undefined value; keeps conditional spreads explicit. */
function present<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

function toOfficialCode(source: ReferenceOfficialCode): OfficialCode {
  return {
    caption: source.caption,
    language: source.language,
    ...(source.languages ? { languages: [...source.languages] } : {}),
    page: source.page,
    pages: sortedUniquePages(source.pages),
    provenance: source.provenance,
    provenanceLabel: source.provenance_label,
    sourceNote: source.source_note,
    code: source.code,
    lineCount: source.line_count,
    ...(present(source.figure) ? { figure: source.figure } : {}),
    ...(present(source.section_label) ? { sectionLabel: source.section_label } : {}),
    ...(present(source.transcribed_from) ? { transcribedFrom: source.transcribed_from } : {}),
    ...(present(source.note) ? { note: source.note } : {}),
  }
}

function toNewExample(source: ReferenceNewExample): NewExample {
  return {
    caption: source.caption,
    language: source.language,
    ...(source.languages ? { languages: [...source.languages] } : {}),
    sourceNote: source.source_note,
    code: source.code,
    lineCount: source.line_count,
    ...(present(source.focus) ? { focus: source.focus } : {}),
    prose: source.prose,
    ...(present(source.page) ? { page: source.page } : {}),
    ...(source.pages ? { pages: sortedUniquePages(source.pages) } : {}),
    ...(present(source.note) ? { note: source.note } : {}),
  }
}

function toBackToBook(source: ReferenceBackToBook): BackToBook {
  return {
    text: source.text,
    sections: [...source.sections],
    ...(present(source.sections_label) ? { sectionsLabel: source.sections_label } : {}),
    pages: sortedUniquePages(source.pages),
  }
}

function toCard(deck: ReferenceDeck, source: ReferenceCard): Card {
  const backToBook = toBackToBook(source.back_to_book)
  const officialCode = source.official_code ? toOfficialCode(source.official_code) : undefined
  const newExample = source.new_example ? toNewExample(source.new_example) : undefined
  const rich: RichCard = {
    num: source.num,
    nav: source.nav,
    tag: source.tag,
    question: source.question,
    cardFace: source.card_face,
    expansion: source.expansion,
    bookExample: source.book_example,
    ...(officialCode ? { officialCode } : {}),
    ...(newExample ? { newExample } : {}),
    recall: source.recall,
    backToBook,
  }
  return {
    id: `ch${deck.chapter.number}-curated-${source.num}`,
    section: backToBook.sections[0] ?? null,
    front: source.question,
    back: source.card_face,
    excerpt: officialCode ? officialCode.code : source.book_example,
    page: backToBook.pages[0] ?? deck.chapter.pdf_pages.start,
    pages: backToBook.pages,
    kind: 'qa',
    origin: 'curated',
    rich,
  }
}

export function toCuratedDeck(deck: ReferenceDeck): CuratedDeck {
  return {
    id: deck.id,
    book: { title: deck.book.title, author: deck.book.author },
    chapter: {
      number: deck.chapter.number,
      title: deck.chapter.title,
      startPage: deck.chapter.pdf_pages.start,
      endPage: deck.chapter.pdf_pages.end,
    },
    cards: deck.cards.map(card => toCard(deck, card)),
  }
}

/** Every committed curated deck, already converted to the plugin's `Card`. */
export const curatedDecks: readonly CuratedDeck[] = referenceDecks.decks.map(toCuratedDeck)

/* -------------------------------------------------------------------------- */
/* Matching and attachment.                                                   */

/** Fold case, punctuation, symbols, and whitespace so spellings compare equal. */
function normalize(value: string | undefined): string {
  return (value ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

/** Title OR author must identify the same book; short strings never match. */
function sameBook(deck: CuratedDeck, book: CuratedBookLike): boolean {
  const bookTitle = normalize(book.title)
  const deckTitle = normalize(deck.book.title)
  const titleMatches = bookTitle.length >= 4 && deckTitle.length >= 4
    && (bookTitle.includes(deckTitle) || deckTitle.includes(bookTitle))

  const bookAuthor = normalize(book.author)
  const deckAuthor = normalize(deck.book.author)
  const authorMatches = bookAuthor.length >= 4 && deckAuthor.length >= 4
    && (bookAuthor.includes(deckAuthor) || deckAuthor.includes(bookAuthor))

  return titleMatches || authorMatches
}

/** Printed chapter number plus an overlapping PDF page range. */
function sameChapter(deck: CuratedDeck, chapter: Chapter): boolean {
  if (chapter.num !== deck.chapter.number) return false
  return chapter.startPage <= deck.chapter.endPage && chapter.endPage >= deck.chapter.startPage
}

/** Empty chapters and wholly deterministic chapters may be upgraded. */
function mayReplaceCards(cards: readonly Card[]): boolean {
  return cards.length === 0 || cards.every(card => card.origin === 'auto')
}

function curatedWarning(chapterNumber: number): string {
  return `第 ${chapterNumber} 章使用手写精读卡`
}

/**
 * Attach curated decks to a book, replacing only `auto`/empty card sets.
 * Returns the input object unchanged when no chapter qualifies.
 */
export function applyCuratedDecks(book: BookDetail, decks?: readonly CuratedDeck[]): CuratedApplyResult<BookDetail>
export function applyCuratedDecks<T extends CuratedBookLike>(book: T, decks?: readonly CuratedDeck[]): CuratedApplyResult<T>
export function applyCuratedDecks<T extends CuratedBookLike>(
  book: T,
  decks: readonly CuratedDeck[] = curatedDecks,
): CuratedApplyResult<T> {
  const applied: number[] = []
  const chapters = book.chapters.map(chapter => {
    if (!mayReplaceCards(chapter.cards)) return chapter
    const deck = decks.find(candidate => sameBook(candidate, book) && sameChapter(candidate, chapter))
    if (!deck) return chapter
    applied.push(deck.chapter.number)
    // Clone so callers can never mutate the shared converted deck.
    return { ...chapter, cards: deck.cards.map(card => structuredClone(card)) }
  })

  if (applied.length === 0) return { book, changed: false }

  const warnings = [...(book.detection.warnings ?? [])]
  for (const chapterNumber of applied) {
    const warning = curatedWarning(chapterNumber)
    if (!warnings.includes(warning)) warnings.push(warning)
  }
  const detection: DetectionInfo = { ...book.detection, warnings }
  const cardCount = chapters.reduce((total, chapter) => total + chapter.cards.length, 0)
  return { book: { ...book, chapters, detection, cardCount }, changed: true }
}
