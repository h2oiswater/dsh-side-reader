/**
 * Host-side checks for the background generation job table.
 *
 * The reader no longer holds the model request, so these tests pin down the
 * contract it relies on: start returns immediately, duplicate starts reuse the
 * same job, the list reports live status, and cancel aborts the generator.
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GenerateError } from '../src/server/generate.ts'
import { GenerationJobManager } from '../src/server/jobs.ts'

const BOOK_ID = '11111111-1111-4111-8111-111111111111'

function makeBook() {
  return {
    id: BOOK_ID,
    title: 'Background Jobs',
    author: 'Test',
    pageCount: 10,
    chapterCount: 1,
    cardCount: 0,
    importedAt: '2026-01-01T00:00:00.000Z',
    bytes: 1024,
    language: 'en',
    detection: { method: 'outline', confidence: 'high' },
    chapters: [{
      index: 1,
      num: 1,
      title: 'A chapter',
      startPage: 1,
      endPage: 10,
      wordCount: 10,
      blocks: [],
      cards: [],
    }],
  }
}

function stubBook(book = makeBook()) {
  return {
    get: async id => (id === book.id ? book : null),
  }
}

function successResponse(book) {
  return {
    book: { ...book, cardCount: 2 },
    meta: {
      provider: 'mock',
      model: 'mock-1',
      elapsedMs: 3,
      inputChars: 10,
      truncated: false,
      repaired: false,
      dropped: 0,
      warnings: [],
    },
  }
}

async function waitFor(predicate, label) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (predicate()) return
    await new Promise(resolve => setTimeout(resolve, 5))
  }
  throw new Error(`timed out waiting for ${label}`)
}

test('start returns a running job and the list settles to success', async () => {
  const book = makeBook()
  let release
  const gate = new Promise(resolve => { release = resolve })
  const manager = new GenerationJobManager({
    store: stubBook(book),
    generate: {
      generate: async () => {
        await gate
        return successResponse(book)
      },
    },
  })

  const started = await manager.start({ bookId: BOOK_ID, chapterIndex: 0 })
  assert.equal(started.status, 'running')
  assert.equal(started.bookTitle, 'Background Jobs')
  assert.equal(started.chapterTitle, 'A chapter')
  assert.equal(started.elapsedMs >= 0, true)

  // A second start for the same chapter reuses the running job.
  const duplicate = await manager.start({ bookId: BOOK_ID, chapterIndex: 0 })
  assert.equal(duplicate.id, started.id)
  assert.equal(manager.list().length, 1)

  release()
  await waitFor(
    () => manager.list().find(job => job.id === started.id)?.status === 'success',
    'job success',
  )
  const finished = manager.list()[0]
  assert.equal(finished.status, 'success')
  assert.equal(finished.meta?.provider, 'mock')
  assert.equal(finished.chapterCardCount, 0)
  assert.equal(finished.bookCardCount, 2)
  assert.equal(typeof finished.finishedAt, 'string')
})

test('cancel aborts the generator and settles as cancelled', async () => {
  const book = makeBook()
  let aborted = false
  const manager = new GenerationJobManager({
    store: stubBook(book),
    generate: {
      generate: (_request, signal) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true
          reject(new GenerateError(409, 'cancelled', 'cancelled'))
        }, { once: true })
      }),
    },
  })

  const started = await manager.start({ bookId: BOOK_ID, chapterIndex: 0 })
  const cancelling = manager.cancel(started.id)
  assert.equal(cancelling.cancelling, true)
  await waitFor(() => aborted, 'generator abort')
  await waitFor(
    () => manager.list().find(job => job.id === started.id)?.status === 'cancelled',
    'job cancellation',
  )
  assert.equal(manager.list()[0].status, 'cancelled')
  assert.equal(manager.list()[0].cancelling, false)
})

test('generator failures are retained for the task drawer', async () => {
  const manager = new GenerationJobManager({
    store: stubBook(),
    generate: {
      generate: async () => {
        throw new GenerateError(502, 'llm-failed', 'The model call failed.')
      },
    },
  })

  const started = await manager.start({ bookId: BOOK_ID, chapterIndex: 0 })
  await waitFor(
    () => manager.list().find(job => job.id === started.id)?.status === 'error',
    'job error',
  )
  const failed = manager.list()[0]
  assert.equal(failed.status, 'error')
  assert.equal(failed.error?.code, 'llm-failed')
  assert.equal(failed.error?.status, 502)
})

test('unknown books, chapters, and jobs keep their HTTP-style codes', async () => {
  const manager = new GenerationJobManager({
    store: stubBook(),
    generate: { generate: async () => successResponse(makeBook()) },
  })
  await assert.rejects(
    manager.start({ bookId: BOOK_ID, chapterIndex: 9 }),
    error => error.code === 'chapter-out-of-range' && error.status === 400,
  )
  await assert.rejects(
    manager.start({ bookId: '22222222-2222-4222-8222-222222222222', chapterIndex: 0 }),
    error => error.code === 'book-not-found' && error.status === 404,
  )
  assert.throws(() => manager.cancel('missing'), error => error.code === 'job-not-found' && error.status === 404)
})
