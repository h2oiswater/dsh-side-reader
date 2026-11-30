/**
 * Curated rich-card ingestion and stored-book migration tests.
 *
 * Run with: node --test tests/curated.test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import bundledDecks from '../src/shared/curated-decks.json' with { type: 'json' }
import { applyCuratedDecks, curatedDecks, toCuratedDeck } from '../src/server/curated.ts'
import { Pdf2CardStore, summarizeBook } from '../src/server/store.ts'
import { BOOK_AUTHOR, BOOK_ID, BOOK_TITLE } from './fixtures/synthetic-book.mjs'
import { referenceDecks } from './fixtures/synthetic-decks.mjs'

const syntheticDecks = referenceDecks.map(toCuratedDeck)

function autoCard(chapterNumber, index) {
  const page = chapterNumber === 4 ? 10 : 28
  return {
    id: `ch${chapterNumber}-s1-${index}`,
    section: `${chapterNumber}.1`,
    front: 'Auto takeaway',
    back: 'A deterministic takeaway.',
    excerpt: 'A verbatim excerpt from the chapter.',
    page,
    pages: [page],
    kind: 'takeaway',
    origin: 'auto',
  }
}

function fakeChapter(num, startPage, endPage, cards) {
  return {
    index: num,
    num,
    title: `Chapter ${num}`,
    startPage,
    endPage,
    wordCount: 1000,
    blocks: [{ kind: 'heading', page: startPage, text: `Chapter ${num}`, level: 1 }],
    cards,
  }
}

function fakeBook(overrides = {}) {
  const chapters = [
    fakeChapter(4, 10, 12, [autoCard(4, 1), autoCard(4, 2)]),
    fakeChapter(10, 28, 30, [autoCard(10, 1), autoCard(10, 2)]),
  ]
  return {
    id: BOOK_ID,
    title: BOOK_TITLE,
    author: BOOK_AUTHOR,
    pageCount: 30,
    chapterCount: chapters.length,
    cardCount: 4,
    importedAt: '2026-01-01T00:00:00.000Z',
    bytes: 8,
    language: 'en',
    detection: { method: 'outline', confidence: 'high', warnings: [] },
    chapters,
    ...overrides,
  }
}

function rawDeck(chapterNumber) {
  return referenceDecks.find(deck => deck.chapter.number === chapterNumber)
}

function rawCard(chapterNumber, num) {
  return rawDeck(chapterNumber).cards.find(card => card.num === num)
}

function curatedChapter(book, chapterNumber) {
  return book.chapters.find(chapter => chapter.num === chapterNumber)
}

test('production bundles no deck and leaves a matching book unchanged by default', () => {
  const book = fakeBook()
  assert.deepEqual(bundledDecks, { decks: [] })
  assert.deepEqual(curatedDecks, [])
  const result = applyCuratedDecks(book)
  assert.equal(result.changed, false)
  assert.equal(result.book, book)
})

test('synthetic reference decks convert into two six-card curated decks', () => {
  assert.equal(syntheticDecks.length, 2)
  assert.deepEqual(syntheticDecks.map(deck => deck.chapter.number), [4, 10])
  assert.deepEqual(syntheticDecks.map(deck => deck.cards.length), [6, 6])
  assert.deepEqual(
    syntheticDecks.flatMap(deck => deck.cards.map(card => card.id)),
    [
      'ch4-curated-01', 'ch4-curated-02', 'ch4-curated-03',
      'ch4-curated-04', 'ch4-curated-05', 'ch4-curated-06',
      'ch10-curated-01', 'ch10-curated-02', 'ch10-curated-03',
      'ch10-curated-04', 'ch10-curated-05', 'ch10-curated-06',
    ],
  )
})

test('attaches six rich cards per matching chapter and recomputes the book', () => {
  const original = fakeBook()
  const before = structuredClone(original)
  const { book, changed } = applyCuratedDecks(original, syntheticDecks)

  assert.equal(changed, true)
  assert.notEqual(book, original)
  assert.deepEqual(original, before, 'applyCuratedDecks must not mutate its input')

  const chapter4 = curatedChapter(book, 4)
  const chapter10 = curatedChapter(book, 10)
  assert.ok(chapter4 && chapter10)
  assert.equal(chapter4.cards.length, 6)
  assert.equal(chapter10.cards.length, 6)
  assert.equal(book.cardCount, 12)
  assert.deepEqual(book.detection.warnings, ['第 4 章使用手写精读卡', '第 10 章使用手写精读卡'])

  const card = chapter4.cards[0]
  const source = rawCard(4, '01')
  assert.equal(card.id, 'ch4-curated-01')
  assert.equal(card.section, source.back_to_book.sections[0])
  assert.equal(card.front, source.question)
  assert.equal(card.back, source.card_face)
  assert.equal(card.excerpt, source.official_code.code)
  assert.equal(card.page, source.back_to_book.pages[0])
  assert.deepEqual(card.pages, [...new Set(source.back_to_book.pages)].sort((a, b) => a - b))
  assert.equal(card.kind, 'qa')
  assert.equal(card.origin, 'curated')

  assert.equal(card.rich.num, source.num)
  assert.equal(card.rich.nav, source.nav)
  assert.equal(card.rich.tag, source.tag)
  assert.equal(card.rich.question, source.question)
  assert.equal(card.rich.cardFace, source.card_face)
  assert.equal(card.rich.expansion, source.expansion)
  assert.equal(card.rich.bookExample, source.book_example)
  assert.equal(card.rich.recall, source.recall)

  const official = card.rich.officialCode
  assert.ok(official)
  assert.equal(official.caption, source.official_code.caption)
  assert.equal(official.language, source.official_code.language)
  assert.deepEqual(official.languages, source.official_code.languages)
  assert.equal(official.page, source.official_code.page)
  assert.deepEqual(official.pages, [10, 11])
  assert.equal(official.provenance, source.official_code.provenance)
  assert.equal(official.provenanceLabel, source.official_code.provenance_label)
  assert.equal(official.sourceNote, source.official_code.source_note)
  assert.equal(official.code, source.official_code.code)
  assert.equal(official.lineCount, source.official_code.line_count)
  assert.equal(official.lineCount, official.code.split('\n').length)
  assert.equal(official.figure, undefined)
  assert.equal('figure' in official, false, 'null figure should be omitted')
  assert.equal('sectionLabel' in official, false, 'null section_label should be omitted')
  assert.equal(official.transcribedFrom, source.official_code.transcribed_from)
  assert.equal(official.note, source.official_code.note)

  const example = card.rich.newExample
  assert.ok(example)
  assert.equal(example.caption, source.new_example.caption)
  assert.equal(example.language, source.new_example.language)
  assert.equal(example.sourceNote, source.new_example.source_note)
  assert.equal(example.code, source.new_example.code)
  assert.equal(example.lineCount, source.new_example.line_count)
  assert.equal(example.lineCount, example.code.split('\n').length)
  assert.equal(example.focus, source.new_example.focus)
  assert.equal(example.prose, source.new_example.prose)
  assert.equal('page' in example, false)
  assert.equal('pages' in example, false)

  assert.equal(card.rich.backToBook.text, source.back_to_book.text)
  assert.deepEqual(card.rich.backToBook.sections, source.back_to_book.sections)
  assert.equal(card.rich.backToBook.sectionsLabel, source.back_to_book.sections_label)
  assert.deepEqual(card.rich.backToBook.pages, [10, 11, 12])

  // A transcribed figure keeps its evidence fields.
  const figureCard = chapter10.cards.find(entry => entry.id === 'ch10-curated-05')
  const figureSource = rawCard(10, '05')
  assert.ok(figureCard?.rich.officialCode)
  assert.equal(figureCard.rich.officialCode.figure, figureSource.official_code.figure)
  assert.equal(figureCard.rich.officialCode.transcribedFrom, 'figure_image')
  assert.equal('note' in figureCard.rich.officialCode, false, 'null note should be omitted')

  // Curated cards are fresh objects, not references into the shared deck.
  assert.notEqual(card.rich, syntheticDecks[0].cards[0].rich)
})

test('is idempotent and never overwrites curated or llm cards', () => {
  const first = applyCuratedDecks(fakeBook(), syntheticDecks)
  assert.equal(first.changed, true)

  const second = applyCuratedDecks(first.book, syntheticDecks)
  assert.equal(second.changed, false)
  assert.equal(second.book, first.book)
  assert.equal(
    second.book.detection.warnings.filter(warning => warning === '第 4 章使用手写精读卡').length,
    1,
  )

  const llmCard = {
    ...autoCard(4, 9),
    id: 'ch4-llm-1',
    kind: 'qa',
    origin: 'llm',
    model: 'test-model',
    generatedAt: '2026-01-02T00:00:00.000Z',
  }
  const curatedCard = {
    ...autoCard(10, 9),
    id: 'ch10-curated-existing',
    kind: 'qa',
    origin: 'curated',
  }

  const protectedBook = fakeBook()
  protectedBook.chapters[0].cards.push(llmCard)
  protectedBook.chapters[1].cards = [curatedCard]
  const protectedResult = applyCuratedDecks(protectedBook, syntheticDecks)
  assert.equal(protectedResult.changed, false)
  assert.equal(protectedResult.book, protectedBook)
  assert.equal(protectedResult.book.chapters[0].cards.length, 3)
  assert.equal(protectedResult.book.chapters[0].cards.at(-1).origin, 'llm')
  assert.equal(protectedResult.book.chapters[1].cards[0].origin, 'curated')

  // One chapter may upgrade while a curated chapter keeps its cards untouched.
  const partialBook = fakeBook()
  partialBook.chapters[1].cards = [curatedCard]
  const partial = applyCuratedDecks(partialBook, syntheticDecks)
  assert.equal(partial.changed, true)
  assert.equal(partial.book.chapters[0].cards.length, 6)
  assert.equal(partial.book.chapters[0].cards[0].origin, 'curated')
  assert.equal(partial.book.chapters[1].cards, partialBook.chapters[1].cards)
  assert.equal(partial.book.cardCount, 7)
  assert.deepEqual(partial.book.detection.warnings, ['第 4 章使用手写精读卡'])
})

test('does not attach a deck to a different book with the same chapters', () => {
  const different = fakeBook({ title: 'A Different Book', author: 'Unrelated Fixture Author' })
  const result = applyCuratedDecks(different, syntheticDecks)
  assert.equal(result.changed, false)
  assert.equal(result.book, different)
  assert.equal(result.book.chapterCount, 2)
  assert.equal(result.book.cardCount, 4)
  assert.equal(result.book.chapters[0].cards.length, 2)
  assert.equal(result.book.chapters[0].cards[0].origin, 'auto')
  assert.deepEqual(result.book.detection.warnings, [])
})

test('store migrates auto cards on get; update rewrites JSON/index without the PDF', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf2card-curated-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const store = new Pdf2CardStore(root, syntheticDecks)
  const detail = fakeBook()
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
  const bookPath = join(root, 'books', `${detail.id}.json`)
  const pdfPath = join(root, 'books', `${detail.id}.pdf`)
  const indexPath = join(root, 'index.json')

  await store.save(detail, pdf)
  assert.deepEqual(new Uint8Array(await readFile(pdfPath)), pdf)

  const opened = await store.get(detail.id)
  assert.ok(opened)
  assert.equal(opened.cardCount, 12)
  const chapter4 = curatedChapter(opened, 4)
  const chapter10 = curatedChapter(opened, 10)
  assert.equal(chapter4.cards.length, 6)
  assert.equal(chapter10.cards.length, 6)
  assert.ok(chapter4.cards.every(card => card.origin === 'curated' && card.rich))
  assert.ok(opened.detection.warnings.includes('第 4 章使用手写精读卡'))

  const stored = JSON.parse(await readFile(bookPath, 'utf8'))
  assert.equal(stored.cardCount, 12)
  assert.equal(stored.chapters[0].cards.length, 6)
  assert.equal(stored.chapters[0].cards[0].origin, 'curated')
  assert.equal(stored.chapters[0].cards[0].rich.officialCode.code.split('\n').length, stored.chapters[0].cards[0].rich.officialCode.lineCount)

  const index = JSON.parse(await readFile(indexPath, 'utf8'))
  assert.deepEqual(index, [summarizeBook(opened)])
  assert.deepEqual(await store.list(), [summarizeBook(opened)])
  assert.equal((await store.list())[0].cardCount, 12)

  // The PDF bytes are not rewritten by the migration.
  assert.deepEqual(new Uint8Array(await readFile(pdfPath)), pdf)

  // A second open sees curated cards and is a no-op, not a second warning.
  const reopened = await store.get(detail.id)
  assert.ok(reopened)
  assert.equal(reopened.cardCount, 12)
  assert.equal(
    reopened.detection.warnings.filter(warning => warning === '第 4 章使用手写精读卡').length,
    1,
  )

  // update() persists a generated/edited detail without needing PDF bytes.
  const updated = structuredClone(opened)
  updated.title = `${BOOK_TITLE} (edited)`
  updated.chapters[0].cards.push({
    ...autoCard(4, 10),
    id: 'ch4-llm-1',
    kind: 'qa',
    origin: 'llm',
    model: 'test-model',
    generatedAt: '2026-01-02T00:00:00.000Z',
  })
  updated.cardCount = updated.chapters.reduce((total, chapter) => total + chapter.cards.length, 0)
  assert.equal(updated.cardCount, 13)
  await store.update(updated)

  const afterUpdate = JSON.parse(await readFile(bookPath, 'utf8'))
  assert.equal(afterUpdate.title, updated.title)
  assert.equal(afterUpdate.cardCount, 13)
  assert.equal(afterUpdate.chapters[0].cards.at(-1).origin, 'llm')
  const indexAfterUpdate = JSON.parse(await readFile(indexPath, 'utf8'))
  assert.deepEqual(indexAfterUpdate, [summarizeBook(updated)])
  assert.deepEqual(new Uint8Array(await readFile(pdfPath)), pdf)
})
