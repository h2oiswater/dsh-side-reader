/**
 * Host-side study records: NotesStore durability, the evaluator prompt/parse
 * path, and the authenticated notes/evaluate routes.
 *
 * Fully offline: a fake LlmService streams one JSON review from an async
 * generator, and all files live in a temp directory.
 *
 *   node --test tests/notes.test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createCardEvaluator, parseEvaluationText, validateEvaluateRequest } from '../src/server/evaluate.ts'
import { buildEvaluationContext } from '../src/server/evaluation-prompt.ts'
import { NotesStore, validateAppendNoteRequest } from '../src/server/notes.ts'
import { createFetchRoutes } from '../src/server/routes.ts'
import { Pdf2CardStore } from '../src/server/store.ts'

const BOOK_ID = '11111111-1111-4111-8111-111111111111'
const CARD_ID = 'card-1'

const EVALUATION = {
  verdict: 'partial',
  score: 72,
  summary: '说出了蓝带代表东风，但把它当成了风力的记号。',
  strengths: ['记得蓝带记录的是东风。'],
  deviations: [{
    claim: '蓝带表示风特别强',
    correction: '蓝带只记录方向，风力要用带结的个数表示。',
    source: '§1.1 · p.10',
  }],
  missing: ['没有提到无风时要把彩带收起来。'],
  suggestion: '下次分别写出彩带颜色和带结个数的用途。',
}

function makeBook() {
  return {
    id: BOOK_ID,
    title: 'The Ribbon Log of Copper Tower',
    author: 'Copper Tower Fixture Workshop',
    pageCount: 40,
    chapterCount: 1,
    cardCount: 1,
    importedAt: '2026-01-01T00:00:00.000Z',
    bytes: 4096,
    language: 'en',
    detection: { method: 'outline', confidence: 'high' },
    chapters: [{
      index: 1,
      num: 1,
      title: 'Wind ribbons',
      startPage: 10,
      endPage: 20,
      wordCount: 120,
      blocks: [
        { kind: 'heading', page: 10, text: 'Chapter 1 Wind ribbons', level: 1 },
        { kind: 'heading', page: 10, text: '1.1 Blue ribbon signals', level: 2 },
        {
          kind: 'para',
          page: 10,
          text: 'The tower keeper ties a blue ribbon to the rail when the wind comes from the east.',
        },
        {
          kind: 'para',
          page: 11,
          text: 'A second knot records stronger wind while the ribbon stays blue.',
        },
        { kind: 'para', page: 12, text: 'On quiet mornings the keeper coils the ribbon in an empty tin.' },
      ],
      cards: [{
        id: CARD_ID,
        section: '1.1 Blue ribbon signals',
        front: 'What does the blue ribbon record?',
        back: 'The blue ribbon records wind from the east.',
        excerpt: 'The blue ribbon records wind from the east.',
        page: 10,
        pages: [10, 11],
        kind: 'qa',
        origin: 'llm',
        rich: {
          num: '01',
          nav: '蓝带记号',
          tag: '理解原理',
          question: '蓝带为什么挂在栏杆上？',
          cardFace: '蓝带表示东风，风大时再在彩带上打一个结。',
          expansion: '守塔人先看风向，再选彩带，最后才按风力决定打几个结。',
          bookExample: '午后刮起东风，守塔人把蓝带系在朝院子的栏杆上。',
          officialCode: {
            caption: 'Choose the direction ribbon',
            language: 'c',
            sourceNote: 'C · 原书代码 · p.10',
            page: 'p.10',
            pages: [10],
            provenance: 'verbatim',
            provenanceLabel: '逐字照录',
            code: 'char ribbon_for_east_wind(void);',
            lineCount: 1,
          },
          newExample: {
            caption: 'Dart example',
            focus: 'color vs knot count',
            language: 'dart',
            sourceNote: 'Dart · 新例子',
            code: 'final ribbon = WindRibbon("blue");\nribbon.addKnot();',
            lineCount: 2,
            prose: 'The ribbon stays blue when the keeper adds a knot.',
          },
          recall: '用自己的话说说蓝色和带结分别记录什么。',
          backToBook: {
            text: '§1.1 · p.10 看栏杆上的彩带。',
            sections: ['1.1'],
            sectionsLabel: '§1.1',
            pages: [10, 11],
          },
        },
      }],
    }],
  }
}

function makeEvaluationLlm(text = JSON.stringify(EVALUATION)) {
  const calls = []
  return {
    calls,
    service: {
      listProviders: () => [{ id: 'mock', name: 'Mock' }],
      listModels: async () => [{ id: 'mock-1', name: 'Mock One' }],
      resolveModelInfo: async (_provider, model) => ({ id: model, name: model }),
      stream(options) {
        calls.push(options)
        return (async function* streamReview() {
          const midpoint = Math.floor(text.length / 2)
          yield { type: 'text-delta', text: text.slice(0, midpoint) }
          yield { type: 'text-delta', text: text.slice(midpoint) }
          yield { type: 'usage', usage: { inputTokens: 120, outputTokens: 40, totalTokens: 160 } }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    },
  }
}

function makeEvaluator(book, notes, llm) {
  return createCardEvaluator({
    store: { get: async id => (id === book.id ? book : null) },
    notes,
    getService: name => (name === 'llm' ? llm.service : undefined),
    config: { provider: 'mock', model: 'mock-1' },
  })
}

function freshSignal() {
  return new AbortController().signal
}

async function tempRoot() {
  return mkdtemp(join(tmpdir(), 'p2c-notes-'))
}

test('NotesStore appends rounds, keeps them across instances, and stores a review', async () => {
  const root = await tempRoot()
  try {
    const store = new NotesStore(root)
    assert.deepEqual(await store.get(BOOK_ID), { bookId: BOOK_ID, cards: {} })

    const first = await store.append({ bookId: BOOK_ID, chapterIndex: 0, cardId: CARD_ID, answer: '守塔人用蓝带记录来自东边的风。' })
    assert.equal(first.notes.cards[`0:${CARD_ID}`].attempts.length, 1)
    assert.equal(first.attempt.answer, '守塔人用蓝带记录来自东边的风。')

    const second = await store.append({ bookId: BOOK_ID, chapterIndex: 0, cardId: CARD_ID, answer: '风变大时加一个结，彩带还是蓝色。' })
    assert.equal(second.notes.cards[`0:${CARD_ID}`].attempts.length, 2)

    // A new store instance reads the same atomic JSON file.
    const reopened = new NotesStore(root)
    const persisted = await reopened.get(BOOK_ID)
    assert.equal(persisted.cards[`0:${CARD_ID}`].attempts.length, 2)
    assert.equal(persisted.cards[`0:${CARD_ID}`].attempts[1].answer, '风变大时加一个结，彩带还是蓝色。')

    const evaluated = await store.setEvaluation(BOOK_ID, 0, CARD_ID, first.attempt.id, {
      ...EVALUATION,
      model: 'mock/mock-1',
      evaluatedAt: new Date().toISOString(),
    })
    assert.equal(evaluated.attempt.evaluation.score, 72)
    assert.equal((await reopened.get(BOOK_ID)).cards[`0:${CARD_ID}`].attempts[0].evaluation.verdict, 'partial')

    const file = JSON.parse(await readFile(join(root, 'notes', `${BOOK_ID}.json`), 'utf8'))
    assert.equal(file.version, 1)
    assert.equal(file.bookId, BOOK_ID)

    await store.deleteBook(BOOK_ID)
    assert.deepEqual(await store.get(BOOK_ID), { bookId: BOOK_ID, cards: {} })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('NotesStore rejects short answers and reports a corrupt file', async () => {
  const root = await tempRoot()
  try {
    const store = new NotesStore(root)
    await assert.rejects(
      store.append({ bookId: BOOK_ID, chapterIndex: 0, cardId: CARD_ID, answer: '太短' }),
      error => error.status === 400 && error.code === 'note-too-short',
    )

    const { mkdir } = await import('node:fs/promises')
    await mkdir(join(root, 'notes'), { recursive: true })
    await writeFile(join(root, 'notes', `${BOOK_ID}.json`), '{not json')
    await assert.rejects(
      store.get(BOOK_ID),
      error => error.status === 500 && error.code === 'notes-corrupt',
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('validateAppendNoteRequest and validateEvaluateRequest reject bad shapes', () => {
  assert.throws(
    () => validateAppendNoteRequest({ bookId: 'nope', chapterIndex: 0, cardId: CARD_ID, answer: 'long enough answer' }),
    error => error.status === 400 && error.code === 'invalid-request',
  )
  assert.throws(
    () => validateAppendNoteRequest({ bookId: BOOK_ID, chapterIndex: -1, cardId: CARD_ID, answer: 'long enough answer' }),
    error => error.code === 'chapter-out-of-range',
  )
  assert.throws(
    () => validateEvaluateRequest({ bookId: BOOK_ID, chapterIndex: 0, cardId: CARD_ID }),
    error => error.code === 'invalid-request',
  )
  const parsed = validateEvaluateRequest({
    bookId: BOOK_ID,
    chapterIndex: 0,
    cardId: CARD_ID,
    attemptId: 'attempt-1',
    sessionId: 'session-1',
  })
  assert.equal(parsed.attemptId, 'attempt-1')
  assert.equal(parsed.sessionId, 'session-1')
})

test('the evaluator grounds the prompt, passes session routing, and stores the review', async () => {
  const root = await tempRoot()
  try {
    const book = makeBook()
    const notes = new NotesStore(root)
    const saved = await notes.append({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      answer: '守塔人用蓝带表示东风，我以为蓝色也表示风很强。',
    })
    const llm = makeEvaluationLlm()
    const evaluator = makeEvaluator(book, notes, llm)

    const result = await evaluator.evaluate({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      attemptId: saved.attempt.id,
      sessionId: 'session-42',
    }, freshSignal())

    assert.equal(result.attempt.evaluation.verdict, 'partial')
    assert.equal(result.attempt.evaluation.score, 72)
    assert.equal(result.attempt.evaluation.model, 'mock/mock-1')
    assert.ok(!Number.isNaN(Date.parse(result.attempt.evaluation.evaluatedAt)))

    assert.equal(llm.calls.length, 1)
    const call = llm.calls[0]
    assert.equal(call.provider, 'mock')
    assert.equal(call.model, 'mock-1')
    assert.equal(call.sessionId, 'session-42')
    assert.equal(call.purpose, 'pdf2card-evaluation')
    assert.match(call.system, /JSON/)
    assert.match(call.system, /verdict/)
    const user = call.messages[0].content[0].text
    assert.match(user, /守塔人用蓝带表示东风/)
    assert.match(user, /\[p\.10\]/)
    assert.match(user, /BOOK_TEXT_START/)
    assert.match(user, /蓝带为什么挂在栏杆上/)
    assert.match(user, /第 1 次复述/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('evaluation falls back to a scoped session id and a later round sees the earlier review', async () => {
  const root = await tempRoot()
  try {
    const book = makeBook()
    const notes = new NotesStore(root)
    const first = await notes.append({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      answer: '守塔人用蓝带表示东风。',
    })
    const llm = makeEvaluationLlm()
    const evaluator = makeEvaluator(book, notes, llm)
    await evaluator.evaluate({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      attemptId: first.attempt.id,
    }, freshSignal())
    assert.equal(llm.calls[0].sessionId, `pdf2card-eval-${BOOK_ID}-0-${CARD_ID}`)

    const second = await notes.append({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      answer: '蓝带只表示东风，带结的个数才记录风有多强。',
    })
    await evaluator.evaluate({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      attemptId: second.attempt.id,
    }, freshSignal())
    const prompt = llm.calls[1].messages[0].content[0].text
    assert.match(prompt, /第 1 次复述/)
    assert.match(prompt, /守塔人用蓝带表示东风/)
    assert.match(prompt, /蓝带只记录方向/)
    assert.match(prompt, /第 2 次复述/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an unparseable review fails after the answer was saved', async () => {
  const root = await tempRoot()
  try {
    const book = makeBook()
    const notes = new NotesStore(root)
    const saved = await notes.append({
      bookId: BOOK_ID,
      chapterIndex: 0,
      cardId: CARD_ID,
      answer: '守塔人用蓝带表示东风。',
    })
    const llm = makeEvaluationLlm('不是 JSON，也没有结构')
    const evaluator = makeEvaluator(book, notes, llm)
    await assert.rejects(
      evaluator.evaluate({
        bookId: BOOK_ID,
        chapterIndex: 0,
        cardId: CARD_ID,
        attemptId: saved.attempt.id,
      }, freshSignal()),
      error => error.status === 502 && error.code === 'invalid-evaluation',
    )
    const persisted = await notes.get(BOOK_ID)
    assert.equal(persisted.cards[`0:${CARD_ID}`].attempts.length, 1)
    assert.equal(persisted.cards[`0:${CARD_ID}`].attempts[0].evaluation, undefined)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('parseEvaluationText clamps scores and rejects a review without a verdict', () => {
  const parsed = parseEvaluationText(JSON.stringify({ ...EVALUATION, score: 140, verdict: 'correct' }))
  assert.equal(parsed.score, 100)
  assert.equal(parsed.verdict, 'accurate')
  assert.equal(parsed.deviations[0].source, '§1.1 · p.10')
  assert.equal(parseEvaluationText('{"summary":"x","suggestion":"y"}'), null)
})

test('the notes and evaluate routes share the exact-route contract', async () => {
  const root = await tempRoot()
  try {
    const store = new Pdf2CardStore(root)
    await store.save(makeBook(), new Uint8Array([0x25, 0x50, 0x44, 0x46]))
    const notes = new NotesStore(root)
    const book = makeBook()
    const llm = makeEvaluationLlm()
    const evaluator = makeEvaluator(book, notes, llm)
    const routes = createFetchRoutes({
      store,
      notes,
      evaluate: (request, signal) => evaluator.evaluate(request, signal),
    })
    const byPath = new Map(routes.map(route => [route.path, route]))
    const call = (path, init) => {
      const route = byPath.get(path.split('?')[0])
      assert.ok(route, `no route for ${path}`)
      return route.fetch(new Request(`http://localhost${path}`, init))
    }

    const listed = await call(`/api/pdf2card/notes?bookId=${BOOK_ID}`)
    assert.equal(listed.status, 200)
    assert.deepEqual(await listed.json(), { notes: { bookId: BOOK_ID, cards: {} } })

    const appended = await call('/api/pdf2card/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        bookId: BOOK_ID,
        chapterIndex: 0,
        cardId: CARD_ID,
        answer: '守塔人用蓝带表示东风。',
      }),
    })
    assert.equal(appended.status, 201)
    const appendBody = await appended.json()
    assert.equal(appendBody.attempt.answer, '守塔人用蓝带表示东风。')

    const evaluated = await call('/api/pdf2card/evaluate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        bookId: BOOK_ID,
        chapterIndex: 0,
        cardId: CARD_ID,
        attemptId: appendBody.attempt.id,
        sessionId: 'session-1',
      }),
    })
    assert.equal(evaluated.status, 200)
    const evaluateBody = await evaluated.json()
    assert.equal(evaluateBody.attempt.evaluation.score, 72)

    const short = await call('/api/pdf2card/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bookId: BOOK_ID, chapterIndex: 0, cardId: CARD_ID, answer: '太短' }),
    })
    assert.equal(short.status, 400)
    assert.equal((await short.json()).error.code, 'note-too-short')

    const unknownCard = await call('/api/pdf2card/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bookId: BOOK_ID, chapterIndex: 0, cardId: 'missing', answer: '这一遍写够十个字了' }),
    })
    assert.equal(unknownCard.status, 404)
    assert.equal((await unknownCard.json()).error.code, 'card-not-found')

    const deleted = await call('/api/pdf2card/delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: BOOK_ID }),
    })
    assert.equal(deleted.status, 200)
    const afterDelete = await call(`/api/pdf2card/notes?bookId=${BOOK_ID}`)
    assert.deepEqual((await afterDelete.json()).notes.cards, {})
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('evaluation context prefers the card pages and stays bounded', () => {
  const book = makeBook()
  const chapter = book.chapters[0]
  chapter.blocks.push({ kind: 'para', page: 18, text: 'Far away filler. '.repeat(2000) })
  const card = chapter.cards[0]
  const context = buildEvaluationContext(chapter, card)
  assert.ok(context.inputChars <= 24_000)
  assert.match(context.text, /\[p\.10\]/)
  assert.ok(!context.text.includes('Far away filler'), 'distant pages are not included while the card slice is enough')
})
