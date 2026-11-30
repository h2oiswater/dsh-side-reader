/**
 * Host-half checks that need no network and no extra packages:
 *  - invariants of an original synthetic book and its injected decks;
 *  - a full store round-trip in a temp directory, including index rebuild;
 *  - the Fetch route contract with an injected parser and an in-memory store.
 *
 * Run with: node --test tests/parse.test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { assembleChapters, detectChapters } from '../src/server/chapters.ts'
import { applyCuratedDecks, toCuratedDeck } from '../src/server/curated.ts'
import { linesFromItems } from '../src/server/layout.ts'
import { createFetchRoutes, decodeFilename } from '../src/server/routes.ts'
import { Pdf2CardStore, summarizeBook } from '../src/server/store.ts'
import { makeSyntheticBook } from './fixtures/synthetic-book.mjs'
import { referenceDecks } from './fixtures/synthetic-decks.mjs'

const { book } = applyCuratedDecks(makeSyntheticBook(), referenceDecks.map(toCuratedDeck))

const chapter4 = book.chapters.find(chapter => chapter.num === 4)
const chapter10 = book.chapters.find(chapter => chapter.num === 10)

test('synthetic fixture keeps the expected chapter and card structure', () => {
  assert.equal(book.pageCount, 63)
  assert.equal(book.chapterCount, 21)
  assert.equal(book.chapters.length, 21)
  assert.equal(book.detection.method, 'outline')
  assert.equal(book.detection.confidence, 'high')
  assert.ok(book.title.length > 0)
  assert.deepEqual(
    book.chapters.map(chapter => chapter.index),
    Array.from({ length: 21 }, (_, index) => index + 1),
  )
  assert.equal(chapter4?.startPage, 10)
  assert.equal(chapter4?.endPage, 12)
  assert.equal(chapter10?.startPage, 28)
  assert.equal(chapter10?.endPage, 30)
  // The curated ch04/ch10 decks replace the deterministic cards.
  assert.equal(chapter4?.cards.length, 6)
  assert.equal(chapter10?.cards.length, 6)
  assert.ok(chapter4?.cards.every(card => card.origin === 'curated' && card.kind === 'qa' && card.rich))
  assert.ok(chapter10?.cards.every(card => card.origin === 'curated' && card.kind === 'qa' && card.rich))
  const labels = new Set(chapter4.cards.map(card => card.section))
  for (const num of ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6']) {
    assert.ok(labels.has(num), `missing curated section ${num}`)
  }
})

test('every chapter and card satisfies the shared contract', () => {
  let cardCount = 0
  const cardIds = new Set()
  for (const chapter of book.chapters) {
    assert.ok(chapter.startPage >= 1 && chapter.endPage <= book.pageCount)
    assert.ok(chapter.startPage <= chapter.endPage)
    assert.ok(chapter.wordCount > 0, `chapter ${chapter.index} has no counted words`)
    assert.ok(Array.isArray(chapter.blocks) && chapter.blocks.length > 0)
    assert.ok(Array.isArray(chapter.cards))
    const first = chapter.blocks[0]
    assert.equal(first.kind, 'heading', `chapter ${chapter.index} does not start with a heading`)
    assert.equal(first.level, 1)
    assert.equal(first.page, chapter.startPage)
    for (const block of chapter.blocks) {
      assert.ok(block.page >= chapter.startPage && block.page <= chapter.endPage)
      assert.ok(block.text.length > 0)
      if (block.kind === 'heading') assert.ok(block.level === 1 || block.level === 2)
    }
    for (const card of chapter.cards) {
      cardCount++
      assert.ok(card.id.length > 0)
      assert.ok(!cardIds.has(card.id), `duplicate card id ${card.id}`)
      cardIds.add(card.id)
      assert.ok(card.front.length > 0)
      assert.ok(card.back.length > 0)
      assert.ok(card.excerpt.length > 0)
      assert.ok(card.section === null || card.section.length > 0)
      assert.ok(card.pages.length > 0)
      assert.ok(card.pages.includes(card.page))
      assert.deepEqual(card.pages, [...card.pages].sort((left, right) => left - right))
      assert.equal(new Set(card.pages).size, card.pages.length)
      assert.ok(card.page >= chapter.startPage && card.page <= chapter.endPage)
      if (card.origin === 'auto') {
        assert.equal(card.kind, 'takeaway')
        assert.ok(card.excerpt.length <= 602, `card ${card.id} excerpt is too long`)
      } else {
        assert.equal(card.kind, 'qa')
        assert.ok(card.rich, `card ${card.id} has no rich detail`)
        assert.equal(card.front, card.rich.question)
        assert.equal(card.back, card.rich.cardFace)
        assert.ok(/[？?]$/.test(card.rich.question), `card ${card.id} question is not a question`)
        assert.ok(card.rich.cardFace.length > 0)
        assert.ok(card.rich.expansion.length > 0)
        assert.ok(card.rich.recall.length > 0)
        assert.ok(card.rich.backToBook.pages.length > 0)
        for (const figure of [card.rich.officialCode, card.rich.newExample]) {
          if (figure === undefined) continue
          assert.equal(figure.lineCount, figure.code.split('\n').length)
          assert.ok(!figure.code.endsWith('\n'))
          assert.ok(figure.sourceNote.length > 0)
        }
      }
    }
  }
  assert.equal(cardCount, book.cardCount)
  assert.equal(cardCount, book.chapters.reduce((sum, chapter) => sum + chapter.cards.length, 0))
})

test('store round-trips a book and rebuilds a corrupt index', async t => {
  const root = await mkdtemp(join(tmpdir(), 'pdf2card-store-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const store = new Pdf2CardStore(root)
  const detail = structuredClone(book)
  const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])

  await store.save(detail, pdf)
  assert.deepEqual(await store.list(), [summarizeBook(detail)])
  assert.deepEqual(await store.get(detail.id), detail)
  assert.deepEqual(new Uint8Array(await readFile(join(root, 'books', `${detail.id}.pdf`))), pdf)

  const index = JSON.parse(await readFile(join(root, 'index.json'), 'utf8'))
  assert.equal(index.length, 1)
  assert.equal(index[0].id, detail.id)
  assert.equal(index[0].chapters, undefined)

  await rm(join(root, 'index.json'))
  assert.deepEqual(await store.list(), [summarizeBook(detail)])

  await writeFile(join(root, 'index.json'), '{ this is not json')
  assert.deepEqual(await store.list(), [summarizeBook(detail)])

  assert.equal(await store.delete(detail.id), true)
  assert.equal(await store.delete(detail.id), false)
  assert.deepEqual(await store.list(), [])

  await assert.rejects(store.get('../etc/passwd'), error => error.code === 'invalid-id' && error.status === 400)
  await assert.rejects(store.delete('..'), error => error.code === 'invalid-id')
  await assert.rejects(store.save({ ...detail, id: '../../evil' }, pdf), error => error.code === 'invalid-id')
})

function makeFakeStore() {
  const books = new Map()
  let savedBytes = null
  return {
    savedBytes: () => savedBytes,
    list: async () => [...books.values()].map(summarizeBook),
    get: async id => books.get(id) ?? null,
    save: async (detail, pdf) => {
      books.set(detail.id, detail)
      savedBytes = new Uint8Array(pdf)
    },
    update: async detail => { books.set(detail.id, detail) },
    delete: async id => books.delete(id),
  }
}

const stubParsed = {
  title: 'Stub Book',
  author: 'Stub Author',
  pageCount: 3,
  language: 'en',
  detection: { method: 'fixed-pages', confidence: 'low', warnings: ['stub'] },
  chapters: [{
    index: 1,
    num: null,
    title: 'pages 1–3',
    startPage: 1,
    endPage: 3,
    wordCount: 2,
    blocks: [{ kind: 'para', page: 1, text: 'Hello world.' }],
    cards: [],
  }],
  cardCount: 0,
  parseMs: 1,
}

test('generate route starts a background job and lists its result', async () => {
  const store = makeFakeStore()
  const detail = { ...structuredClone(book), cardCount: 0, chapters: structuredClone(book.chapters).map(chapter => ({ ...chapter, cards: [] })) }
  await store.save(detail, new Uint8Array([1]))
  const seen = []
  const routes = createFetchRoutes({
    store,
    generate: async (request, signal) => {
      seen.push({ request, aborted: signal.aborted })
      return { book: { ...detail, cardCount: 1 }, meta: { provider: 'mock', model: 'mock-1', elapsedMs: 1, inputChars: 1, truncated: false, repaired: false, dropped: 0, warnings: [] } }
    },
  })
  const route = routes.find(candidate => candidate.path === '/api/pdf2card/generate')
  assert.ok(route)
  assert.deepEqual(route.methods, ['POST'])
  const response = await route.fetch(new Request('http://localhost/api/pdf2card/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bookId: detail.id, chapterIndex: 0, sessionId: 's1' }),
  }))
  assert.equal(response.status, 202)
  const body = await response.json()
  assert.equal(body.job.bookId, detail.id)
  assert.equal(body.job.chapterIndex, 0)
  assert.equal(body.job.status, 'running')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].request.chapterIndex, 0)
  assert.equal(seen[0].aborted, false)

  // The route returned before the model call settled; observe it through the
  // task-list route the reader polls.
  const listRoute = routes.find(candidate => candidate.path === '/api/pdf2card/generate/jobs')
  assert.ok(listRoute)
  let job
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const listed = await listRoute.fetch(new Request('http://localhost/api/pdf2card/generate/jobs'))
    const payload = await listed.json()
    job = payload.jobs.find(candidate => candidate.id === body.job.id)
    if (job?.status === 'success') break
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  assert.equal(job?.status, 'success')
  assert.equal(job?.meta?.provider, 'mock')
  assert.equal(job?.chapterCardCount, 0)
})

test('Fetch routes answer with JSON, no-store, and coded errors', async () => {
  const store = makeFakeStore()
  const routes = createFetchRoutes({ store, parse: async () => structuredClone(stubParsed), maxImportBytes: 1024 * 1024 })
  const byPath = new Map(routes.map(route => [route.path, route]))
  const call = (path, init) => {
    const route = byPath.get(path.split('?')[0])
    assert.ok(route, `no route for ${path}`)
    return route.fetch(new Request(`http://localhost${path}`, init))
  }

  const books = await call('/api/pdf2card/books')
  assert.equal(books.status, 200)
  assert.equal(books.headers.get('cache-control'), 'no-store')
  assert.deepEqual((await books.json()).books, [])

  const head = await call('/api/pdf2card/books', { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')

  const badBody = await call('/api/pdf2card/import', { method: 'POST' })
  assert.equal(badBody.status, 400)
  assert.equal((await badBody.json()).error.code, 'empty-body')

  const body = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37])
  const imported = await call('/api/pdf2card/import', {
    method: 'POST',
    body,
    headers: { 'x-pdf2card-filename': encodeURIComponent('my book.pdf') },
  })
  assert.equal(imported.status, 201)
  const importedBody = await imported.json()
  assert.equal(importedBody.book.title, 'Stub Book')
  assert.equal(importedBody.book.author, 'Stub Author')
  assert.equal(importedBody.book.cardCount, 0)
  assert.equal(store.savedBytes().length, body.length)

  const listed = await call('/api/pdf2card/books')
  assert.equal((await listed.json()).books.length, 1)

  const id = importedBody.book.id
  const bookResponse = await call(`/api/pdf2card/book?id=${id}`)
  assert.equal(bookResponse.status, 200)
  assert.equal((await bookResponse.json()).book.id, id)
  assert.equal((await call('/api/pdf2card/book?id=../../etc/passwd')).status, 400)
  assert.equal((await call('/api/pdf2card/book?id=11111111-1111-4111-8111-111111111111')).status, 404)

  assert.equal((await call('/api/pdf2card/delete', { method: 'POST', body: 'not json' })).status, 400)
  const deleted = await call('/api/pdf2card/delete', { method: 'POST', body: JSON.stringify({ id }) })
  assert.equal(deleted.status, 200)
  assert.deepEqual(await deleted.json(), { ok: true })
  assert.equal((await call('/api/pdf2card/delete', { method: 'POST', body: JSON.stringify({ id }) })).status, 404)

  const health = await call('/api/pdf2card/health')
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { ok: true, books: 0 })

  const tinyLimit = createFetchRoutes({
    store: makeFakeStore(),
    parse: async () => structuredClone(stubParsed),
    maxImportBytes: 32,
  })
  const importRoute = tinyLimit.find(route => route.path === '/api/pdf2card/import')
  const tooLarge = await importRoute.fetch(new Request('http://localhost/api/pdf2card/import', {
    method: 'POST',
    body: new Uint8Array(64),
  }))
  assert.equal(tooLarge.status, 413)
  assert.equal((await tooLarge.json()).error.code, 'too-large')
  assert.equal(decodeFilename(encodeURIComponent('../../evil name.pdf')), '.._.._evil name.pdf')
  assert.equal(decodeFilename(null), 'book.pdf')
})

function rawBlock(overrides) {
  return { kind: 'para', page: 1, text: '', size: 12, level: 0, ...overrides }
}

test('line extraction keeps hasEOL breaks but rejoins split CJK runs', () => {
  const lines = linesFromItems([
    { str: 'Hello', hasEOL: false, transform: [10, 0, 0, 10, 50, 700], width: 30 },
    { str: ' world', hasEOL: true, transform: [10, 0, 0, 10, 80, 700], width: 30 },
    { str: '', hasEOL: true, transform: [10, 0, 0, 10, 50, 680], width: 0 },
    { str: 'next line', hasEOL: true, transform: [10, 0, 0, 10, 50, 680], width: 50 },
    { str: '中文', hasEOL: true, transform: [10, 0, 0, 10, 50, 650], width: 20 },
    { str: '继续', hasEOL: true, transform: [10, 0, 0, 10, 70, 650], width: 20 },
  ])
  assert.deepEqual(lines.map(line => line.text), ['Hello world', 'next line', '中文继续'])
  assert.equal(lines[2].y, 650)
})

test('detection cascade falls back in order and assemble builds heading + cards', () => {
  const outline = [
    { title: 'Chapter 1 First', depth: 0, page: 1 },
    { title: '1.1 Opening', depth: 1, page: 1 },
    { title: 'Chapter 2 Second', depth: 0, page: 5 },
  ]
  const fromOutline = detectChapters({ outline, blocks: [], pageCount: 10, language: 'en' })
  assert.equal(fromOutline.method, 'outline')
  assert.equal(fromOutline.confidence, 'high')
  assert.equal(fromOutline.plans.length, 2)
  assert.equal(fromOutline.plans[0].title, 'First')
  assert.equal(fromOutline.plans[0].sections[0].num, '1.1')

  // An outline that only names the marker is paired with the printed title line.
  const markerOutline = [
    { title: 'Chapter 1', depth: 0, page: 1 },
    { title: 'Chapter 2', depth: 0, page: 5 },
  ]
  const markerBlocks = [
    rawBlock({ kind: 'heading', text: 'Chapter 1', level: 1, page: 1 }),
    rawBlock({ kind: 'heading', text: 'Getting Started', level: 0, page: 1 }),
    rawBlock({ text: 'Body text.', page: 1 }),
  ]
  const fromMarkers = detectChapters({ outline: markerOutline, blocks: markerBlocks, pageCount: 10, language: 'en' })
  assert.equal(fromMarkers.method, 'outline')
  assert.equal(fromMarkers.plans[0].title, 'Getting Started')

  const fontBlocks = [
    rawBlock({ kind: 'heading', text: 'Chapter 1 Alpha', level: 1, page: 1 }),
    rawBlock({ text: 'Alpha body text here.', page: 1 }),
    rawBlock({ kind: 'heading', text: 'Chapter 2 Beta', level: 1, page: 3 }),
    rawBlock({ text: 'Beta body text here.', page: 3 }),
  ]
  const fromFont = detectChapters({ outline: [], blocks: fontBlocks, pageCount: 5, language: 'en' })
  assert.equal(fromFont.method, 'font-size')
  assert.equal(fromFont.confidence, 'medium')
  assert.equal(fromFont.plans.length, 2)
  const fontChapters = assembleChapters(fromFont.plans, fontBlocks, 5, 'en')
  assert.equal(fontChapters.length, 2)
  assert.deepEqual(fontChapters[0].blocks[0], { kind: 'heading', page: 1, text: 'Chapter 1 Alpha', level: 1 })
  assert.equal(fontChapters[0].title, 'Alpha')
  assert.equal(fontChapters[0].cards.length, 1)
  assert.equal(fontChapters[0].cards[0].front, 'Alpha')

  const inlineBlocks = [
    rawBlock({ text: '1.1 Opening. First body sentence. Second body sentence.', page: 1 }),
    rawBlock({ text: '1.2 Middle. More body text follows here.', page: 2 }),
    rawBlock({ text: '2.1 Third. Another body sentence appears.', page: 4 }),
  ]
  const fromInline = detectChapters({ outline: [], blocks: inlineBlocks, pageCount: 6, language: 'en' })
  assert.equal(fromInline.method, 'inline-regex')
  assert.equal(fromInline.confidence, 'low')
  assert.equal(fromInline.plans.length, 2)
  assert.equal(fromInline.plans[0].num, 1)
  assert.equal(fromInline.plans[0].sections.length, 2)

  const fromFixed = detectChapters({ outline: [], blocks: [rawBlock({ text: 'Only prose.' })], pageCount: 45, language: 'en' })
  assert.equal(fromFixed.method, 'fixed-pages')
  assert.equal(fromFixed.confidence, 'low')
  assert.equal(fromFixed.plans.length, 3)
})
