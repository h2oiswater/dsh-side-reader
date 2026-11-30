/**
 * Host-side checks for the LLM rich-card generator.
 *
 * Fully offline: a fake LlmService streams JSON decks from an async generator
 * and an in-memory store records writes. Run with:
 *
 *   node --test tests/generate.test.mjs
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCardGenerator, GenerateError } from '../src/server/generate.ts'

const BOOK_ID = '11111111-1111-4111-8111-111111111111'
const MOCK_CONFIG = { provider: 'mock', model: 'mock-1' }

const CODE_LINES = [
  'int tally_blue_trays(int shelf_number);',
  'int weigh_clay_tokens(int tray_number);',
  'void chalk_tray_count(int count, char mark);',
  'int find_awning_shelf(int tray_number, int row_number);',
]

function makeBook() {
  return {
    id: BOOK_ID,
    title: 'Counting Trays at Pebble Gate',
    author: 'Pebble Gate Fixture Workshop',
    pageCount: 40,
    chapterCount: 2,
    cardCount: 3,
    importedAt: '2026-01-01T00:00:00.000Z',
    bytes: 4096,
    language: 'en',
    detection: { method: 'outline', confidence: 'high' },
    chapters: [
      {
        index: 1,
        num: 1,
        title: 'Tray tallies',
        startPage: 10,
        endPage: 20,
        wordCount: 120,
        blocks: [
          { kind: 'heading', page: 10, text: 'Chapter 1 Tray tallies', level: 1 },
          { kind: 'heading', page: 10, text: '1.1 Chalk rings', level: 2 },
          {
            kind: 'para',
            page: 10,
            text: 'The crew chalks one ring for each tray moved under the awning. A double ring marks a tray that moved back outside.',
          },
          {
            kind: 'para',
            page: 11,
            text: `${CODE_LINES[0]}\n${CODE_LINES[1]}`,
          },
          {
            kind: 'para',
            page: 12,
            text: `${CODE_LINES[2]}\n${CODE_LINES[3]}`,
          },
        ],
        cards: [{
          id: 'ch1-s1-1',
          section: '1.1 Chalk rings',
          front: 'Chalk rings',
          back: 'The crew chalks one ring for each tray moved under the awning.',
          excerpt: 'The crew chalks one ring for each tray moved under the awning.',
          page: 10,
          pages: [10],
          kind: 'takeaway',
          origin: 'auto',
        }],
      },
      {
        index: 2,
        num: 2,
        title: 'Spare trays',
        startPage: 21,
        endPage: 40,
        wordCount: 80,
        blocks: [
          { kind: 'heading', page: 21, text: 'Chapter 2 Spare trays', level: 1 },
          { kind: 'para', page: 21, text: 'The spare trays stay on the top shelf until the wind drops.' },
        ],
        cards: [
          {
            id: 'ch2-s1-1',
            section: null,
            front: 'Spare trays',
            back: 'The crew sets spare trays aside.',
            excerpt: 'The spare trays stay on the top shelf until the wind drops.',
            page: 21,
            pages: [21],
            kind: 'takeaway',
            origin: 'auto',
          },
          {
            id: 'ch2-s1-2',
            section: null,
            front: 'Spare trays again',
            back: 'The crew waits for a lull before moving the spare trays.',
            excerpt: 'The spare trays stay on the top shelf until the wind drops.',
            page: 21,
            pages: [21],
            kind: 'takeaway',
            origin: 'auto',
          },
        ],
      },
    ],
  }
}

function officialCode(code, page) {
  return {
    caption: 'Tray tally function',
    language: 'c',
    page: `p.${page}`,
    pages: [page],
    provenance: 'verbatim',
    provenance_label: '逐字照录',
    source_note: `C · 原书代码 · p.${page} · 逐字照录`,
    code,
    line_count: code.split('\n').length,
  }
}

function newExample(index) {
  return {
    caption: `Dart comparison ${index + 1}`,
    focus: 'ring vs dot',
    language: 'dart',
    source_note: `Dart · 新例子 · ring vs dot`,
    code: `final covered${index} = isUnderAwning(${index});\nfinal mark${index} = covered${index} ? "ring" : "dot";`,
    line_count: 2,
    prose: 'Use a ring for a covered tray and a dot for a tray left in the yard.',
  }
}

function makeCard(index, overrides = {}) {
  const code = CODE_LINES[index]
  const page = 11 + (index % 2)
  return {
    num: String(index + 1).padStart(2, '0'),
    nav: `托盘${index + 1}`,
    tag: index % 2 === 0 ? '理解原理' : '应用判断',
    question: `第 ${index + 1} 条托盘记录为什么用了圆圈？`,
    card_face: '值班员画一个圆圈，表示托盘已经移到遮雨棚下。',
    expansion: '值班员先在门口清点托盘，再到遮雨棚核对编号，最后才在木板上画记号。托盘搬回院子时，值班员在同一个编号旁补画第二个圆圈。',
    book_example: '蓝色托盘进棚后又被挪到院子里，所以它的编号旁边有两个圆圈。',
    recall: '给一个搬回院子的托盘画出正确的记号。',
    official_code: officialCode(code, page),
    new_example: newExample(index),
    back_to_book: {
      text: `§1.1 · PDF ${10 + index} 页看托盘记号。`,
      sections: ['1.1'],
      sections_label: '§1.1',
      pages: [10 + index],
    },
    ...overrides,
  }
}

function validDeck() {
  return JSON.stringify({ cards: [0, 1, 2, 3].map(index => makeCard(index)) }, null, 2)
}

function makeLlm(options = {}) {
  const calls = []
  const providers = options.providers ?? ['mock']
  const textFactory = options.textFactory ?? (() => validDeck())
  const service = {
    listProviders: () => providers.map(id => ({ id, name: id })),
    listModels: options.listModels ?? (async () => [{ id: 'mock-1', name: 'Mock One' }]),
    resolveModelInfo: options.resolveModelInfo ?? (async (_provider, model) => ({
      id: model,
      name: model,
      context: { contextWindow: 128000 },
      defaultMaxTokens: 4096,
      reasoning: { efforts: [{ id: 'off', name: 'Off' }, { id: 'high', name: 'High' }] },
    })),
    stream(requestOptions) {
      const index = calls.length
      calls.push(requestOptions)
      const text = textFactory(index, requestOptions)
      return (async function* streamDeck() {
        const midpoint = Math.floor(text.length / 2)
        yield { type: 'text-delta', text: text.slice(0, midpoint) }
        yield { type: 'text-delta', text: text.slice(midpoint) }
        yield { type: 'usage', usage: { inputTokens: 100, outputTokens: 60, totalTokens: 160 } }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  return { service, calls }
}

function makeStore(book) {
  let current = structuredClone(book)
  const updates = []
  return {
    updates,
    async get(id) {
      return id === current.id ? structuredClone(current) : null
    },
    async update(detail) {
      const copy = structuredClone(detail)
      updates.push(copy)
      current = copy
    },
  }
}

function makeGenerator(book, llm, options = {}) {
  const store = makeStore(book)
  const generator = createCardGenerator({
    store,
    getService(name) {
      if (name === 'llm') return llm.service
      if (name === 'agents') return options.agents
      if (name === 'agentDefaultModel') return options.defaultModel
      return undefined
    },
    ...(options.config ? { config: options.config } : {}),
    ...(options.logger ? { logger: options.logger } : {}),
  })
  return { store, generator }
}

function freshSignal() {
  return new AbortController().signal
}

test('valid deck maps 4 rich cards, replaces only the chapter, and reports meta', async () => {
  const book = makeBook()
  const llm = makeLlm()
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  const response = await generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())

  assert.equal(llm.calls.length, 1)
  assert.equal(store.updates.length, 1)
  assert.equal(response.book.chapters[0].cards.length, 4)
  assert.equal(response.book.cardCount, 6)
  assert.equal(response.book.chapters[1].cards.length, 2)

  for (const [index, card] of response.book.chapters[0].cards.entries()) {
    assert.equal(card.id, `ch1-llm-0${index + 1}`)
    assert.equal(card.kind, 'qa')
    assert.equal(card.origin, 'llm')
    assert.equal(card.model, 'mock/mock-1')
    assert.ok(!Number.isNaN(Date.parse(card.generatedAt)))
    assert.ok(card.rich)
    assert.equal(card.rich.num, `0${index + 1}`)
    assert.equal(card.front, card.rich.question)
    assert.equal(card.back, card.rich.cardFace)
    assert.equal(card.rich.officialCode.provenance, 'verbatim')
    assert.equal(card.rich.officialCode.lineCount, 1)
    assert.equal(card.rich.officialCode.page, `p.${11 + (index % 2)}`)
    assert.equal(card.rich.newExample.lineCount, 2)
    assert.ok(card.excerpt.length > 0)
    assert.ok(card.pages.length > 0)
    assert.equal(card.page, card.pages[0])
    assert.equal(card.section, '1.1 Chalk rings')
  }

  const request = llm.calls[0]
  assert.equal(request.provider, 'mock')
  assert.equal(request.model, 'mock-1')
  assert.equal(request.maxTokens, 8192)
  assert.equal(request.temperature, 0.25)
  assert.equal(request.reasoningEffort, 'off')
  assert.equal(request.purpose, 'pdf2card-cards')
  assert.equal(request.sessionId, `pdf2card-${BOOK_ID}-0`)
  assert.ok(request.signal)
  assert.match(request.system, /official_code/)
  assert.match(request.system, /BOOK_TEXT_START/)
  const userPrompt = request.messages[0].content[0].text
  assert.match(userPrompt, /\[p\.10\]/)
  assert.match(userPrompt, /1\.1 Chalk rings/)
  assert.match(userPrompt, /BOOK_TEXT_END/)

  assert.equal(response.meta.provider, 'mock')
  assert.equal(response.meta.model, 'mock-1')
  assert.ok(response.meta.elapsedMs >= 0)
  assert.ok(response.meta.inputChars > 0)
  assert.equal(response.meta.truncated, false)
  assert.equal(response.meta.repaired, false)
  assert.equal(response.meta.dropped, 0)
  assert.deepEqual(response.meta.warnings, [])
  assert.deepEqual(response.meta.usage, { inputTokens: 100, outputTokens: 60, totalTokens: 160 })
})

test('hallucinated official code is dropped as a pair and the card survives', async () => {
  const book = makeBook()
  const hallucinated = makeCard(0, {
    official_code: officialCode('thisLineDoesNotExistAnywhere();', 11),
  })
  const deck = JSON.stringify({ cards: [hallucinated, makeCard(1), makeCard(2), makeCard(3)] })
  const llm = makeLlm({ textFactory: () => deck })
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  const response = await generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())

  assert.equal(store.updates.length, 1)
  assert.equal(response.book.chapters[0].cards.length, 4)
  const first = response.book.chapters[0].cards[0]
  assert.ok(first.rich)
  assert.equal(first.rich.officialCode, undefined)
  assert.equal(first.rich.newExample, undefined)
  assert.equal(first.excerpt, first.rich.bookExample)
  assert.equal(response.meta.dropped, 0)
  assert.ok(response.meta.warnings.some(warning => (
    warning === '第 1 张卡的原书代码未能在原文中核对，已移除代码块'
  )))
  // The other three cards keep their valid code pairs.
  assert.ok(response.book.chapters[0].cards[1].rich.officialCode)
})

test('invalid JSON triggers exactly one repair call and marks repaired', async () => {
  const book = makeBook()
  const llm = makeLlm({
    textFactory: index => (index === 0 ? 'Sorry, I cannot produce JSON for this chapter.' : validDeck()),
  })
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  const response = await generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())

  assert.equal(llm.calls.length, 2)
  assert.equal(store.updates.length, 1)
  assert.equal(response.meta.repaired, true)
  assert.equal(response.book.chapters[0].cards.length, 4)
  const repairPrompt = llm.calls[1].messages[0].content[0].text
  assert.match(repairPrompt, /REPAIR_START/)
  assert.match(repairPrompt, /Sorry, I cannot produce JSON for this chapter\./)
  assert.match(repairPrompt, /不是合法 JSON/)
  for (const call of llm.calls) {
    assert.equal(call.sessionId, `pdf2card-${BOOK_ID}-0`)
  }
  assert.deepEqual(response.meta.usage, { inputTokens: 200, outputTokens: 120, totalTokens: 320 })
})

test('a terminal provider failure is mapped to not-ready', async () => {
  const book = makeBook()
  const calls = []
  const llm = {
    service: {
      listProviders: () => [{ id: 'mock', name: 'Mock' }],
      listModels: async () => [{ id: 'mock-1', name: 'Mock One' }],
      resolveModelInfo: async (_provider, model) => ({ id: model, name: model }),
      stream(options) {
        calls.push(options)
        return (async function* streamDeck() {
          yield {
            type: 'finish',
            reason: { kind: 'error', failure: { code: 'MISSING_CREDENTIAL', message: 'No API key configured.' } },
          }
        })()
      },
    },
    calls,
  }
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })
  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 503)
      assert.equal(error.code, 'not-ready')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
})

test('a failed repair returns 422 invalid-cards without persisting', async () => {
  const book = makeBook()
  const llm = makeLlm({ textFactory: () => 'still not JSON' })
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 422)
      assert.equal(error.code, 'invalid-cards')
      return true
    },
  )
  assert.equal(llm.calls.length, 2)
  assert.equal(store.updates.length, 0)
})

test('missing LLM service returns 503 llm-unavailable and does not persist', async () => {
  const book = makeBook()
  const store = makeStore(book)
  const generator = createCardGenerator({
    store,
    getService: () => undefined,
  })

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 503)
      assert.equal(error.code, 'llm-unavailable')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
})

test('route resolution follows request > config > session > default', async () => {
  const book = makeBook()
  const providers = ['req-p', 'cfg-p', 'ses-p', 'def-p']
  const routeBook = makeBook()
  const llm = makeLlm({ providers })
  const agents = {
    get(sessionId) {
      return sessionId === 'session-1'
        ? { model: { current: () => ({ provider: 'ses-p', model: 'ses-m' }) } }
        : undefined
    },
  }
  const defaultModel = {
    currentSelection: () => ({ provider: 'def-p', model: 'def-m' }),
  }

  const requestGenerator = makeGenerator(routeBook, llm, {
    agents,
    defaultModel,
    config: { provider: 'cfg-p', model: 'cfg-m' },
  })
  const requestResponse = await requestGenerator.generator.generate({
    bookId: BOOK_ID,
    chapterIndex: 0,
    provider: 'req-p',
    model: 'req-m',
  }, freshSignal())
  assert.equal(llm.calls.at(-1).provider, 'req-p')
  assert.equal(llm.calls.at(-1).model, 'req-m')
  assert.equal(requestResponse.meta.provider, 'req-p')

  const configGenerator = makeGenerator(makeBook(), llm, {
    agents,
    defaultModel,
    config: { provider: 'cfg-p', model: 'cfg-m' },
  })
  await configGenerator.generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())
  assert.equal(llm.calls.at(-1).provider, 'cfg-p')

  const sessionGenerator = makeGenerator(makeBook(), llm, { agents, defaultModel })
  await sessionGenerator.generator.generate({
    bookId: BOOK_ID,
    chapterIndex: 0,
    sessionId: 'session-1',
  }, freshSignal())
  assert.equal(llm.calls.at(-1).provider, 'ses-p')
  assert.equal(llm.calls.at(-1).sessionId, 'session-1')

  const defaultGenerator = makeGenerator(makeBook(), llm, { defaultModel })
  await defaultGenerator.generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())
  assert.equal(llm.calls.at(-1).provider, 'def-p')
})

test('empty model catalog is reported as not-ready', async () => {
  const book = makeBook()
  const llm = makeLlm({ listModels: async () => [] })
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 503)
      assert.equal(error.code, 'not-ready')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
  assert.equal(llm.calls.length, 0)
})

test('unknown provider is reported as model-unavailable', async () => {
  const book = makeBook()
  const llm = makeLlm({ providers: ['elsewhere'] })
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 503)
      assert.equal(error.code, 'model-unavailable')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
})

test('a pre-aborted request never calls the model or updates the store', async () => {
  const book = makeBook()
  const llm = makeLlm()
  const { store, generator } = makeGenerator(book, llm)
  const controller = new AbortController()
  controller.abort()

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, controller.signal),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 409)
      assert.equal(error.code, 'cancelled')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
  assert.equal(llm.calls.length, 0)
})

test('aborting mid-stream stops without persisting', async () => {
  const book = makeBook()
  const controller = new AbortController()
  const calls = []
  const llm = {
    service: {
      listProviders: () => [{ id: 'mock', name: 'Mock' }],
      listModels: async () => [{ id: 'mock-1', name: 'Mock One' }],
      resolveModelInfo: async (_provider, model) => ({ id: model, name: model }),
      stream(options) {
        calls.push(options)
        return (async function* streamDeck() {
          yield { type: 'text-delta', text: '{"cards":' }
          controller.abort()
          yield { type: 'text-delta', text: '[]}' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    },
    calls,
  }
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, controller.signal),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.code, 'cancelled')
      return true
    },
  )
  assert.equal(store.updates.length, 0)
})

test('a duplicate in-flight chapter gets 409 already-running', async () => {
  const book = makeBook()
  let release
  const gate = new Promise(resolve => {
    release = resolve
  })
  const calls = []
  const deck = validDeck()
  const llm = {
    service: {
      listProviders: () => [{ id: 'mock', name: 'Mock' }],
      listModels: async () => [{ id: 'mock-1', name: 'Mock One' }],
      resolveModelInfo: async (_provider, model) => ({ id: model, name: model }),
      stream(options) {
        calls.push(options)
        return (async function* streamDeck() {
          await gate
          yield { type: 'text-delta', text: deck }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    },
    calls,
  }
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  const first = generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())
  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => {
      assert.ok(error instanceof GenerateError)
      assert.equal(error.status, 409)
      assert.equal(error.code, 'already-running')
      return true
    },
  )
  release()
  const response = await first
  assert.equal(response.book.chapters[0].cards.length, 4)
  assert.equal(store.updates.length, 1)
})

test('a very long chapter is capped and reported as truncated', async () => {
  const book = makeBook()
  book.chapters[0].blocks.push({ kind: 'para', page: 20, text: 'x'.repeat(60_000) })
  const llm = makeLlm()
  const { store, generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  const response = await generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal())
  assert.equal(response.meta.truncated, true)
  assert.ok(response.meta.inputChars <= 48_000)
  assert.ok(response.meta.warnings.some(warning => warning.includes('已截断')))
  assert.equal(response.book.chapters[0].cards.length, 4)
  assert.equal(store.updates.length, 1)
})

test('request validation rejects bad ids and chapter indexes', async () => {
  const book = makeBook()
  const llm = makeLlm()
  const { generator } = makeGenerator(book, llm, { config: MOCK_CONFIG })

  await assert.rejects(
    generator.generate({ bookId: 'not-a-uuid', chapterIndex: 0 }, freshSignal()),
    error => error instanceof GenerateError && error.status === 400 && error.code === 'invalid-request',
  )
  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 99 }, freshSignal()),
    error => error instanceof GenerateError && error.status === 400 && error.code === 'chapter-out-of-range',
  )
  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0.5 }, freshSignal()),
    error => error instanceof GenerateError && error.code === 'chapter-out-of-range',
  )
})

test('missing book returns 404 book-not-found', async () => {
  const llm = makeLlm()
  const store = {
    async get() {
      return null
    },
    async update() {
      throw new Error('must not update')
    },
  }
  const generator = createCardGenerator({
    store,
    getService: name => (name === 'llm' ? llm.service : undefined),
  })
  await assert.rejects(
    generator.generate({ bookId: BOOK_ID, chapterIndex: 0 }, freshSignal()),
    error => error instanceof GenerateError && error.status === 404 && error.code === 'book-not-found',
  )
})
