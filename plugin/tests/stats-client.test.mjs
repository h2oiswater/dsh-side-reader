/**
 * Client-side recorder for study statistics: dedupe across reloads, day
 * rollover, integer seconds, and pending survival across a failed flush.
 *
 * No browser globals are used: a Map-backed fake implements the two `Storage`
 * methods the recorder needs, and `now` is a fixed fake clock.
 *
 *   node --test tests/stats-client.test.mjs
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStatsRecorder, STATS_DEDUPE_KEY } from '../src/client/stats.ts'
import { dayKeyOf } from '../src/shared/stats.ts'

const BOOK = { id: 'book-1', title: 'The Button Gardens Ledger' }
const OTHER_BOOK = { id: 'book-2', title: 'The Wind Dial Notebook' }

function fakeStorage(initial = new Map()) {
  const data = initial
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      data.set(key, String(value))
    },
  }
}

function fakeClock(initial) {
  let current = initial
  return {
    now: () => current,
    set(date) { current = date },
    advance(ms) { current = new Date(current.getTime() + ms) },
  }
}

function recorderWith(clock, storage, submit = async () => {}) {
  const calls = []
  const recorder = createStatsRecorder({
    submit: async (delta) => {
      calls.push(delta)
      await submit(delta)
    },
    storage,
    now: clock.now,
  })
  return { recorder, calls }
}

test('markCard dedupes within a day and across a reload', async () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage()
  const { recorder, calls } = recorderWith(clock, storage)

  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  recorder.markCard(0, 'card-1')
  recorder.markCard(1, 'card-1')
  assert.equal(recorder.pending()?.cards, 2)
  await recorder.flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].cards, 2)

  // A reload starts a new recorder on the same storage: already-counted cards
  // must not be counted again, but a new card still is.
  const reloaded = recorderWith(clock, storage).recorder
  reloaded.setActiveBook(BOOK)
  reloaded.markCard(0, 'card-1')
  reloaded.markCard(1, 'card-1')
  assert.equal(reloaded.pending()?.cards, undefined, 'both cards were already counted today')
  reloaded.markCard(0, 'card-2')
  assert.equal(reloaded.pending()?.cards, 1)
  assert.equal(reloaded.pending()?.books.length, 1, 'the reloaded recorder still registers the active book')
})

test('setActiveBook registers the book once per day', () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage()
  const { recorder } = recorderWith(clock, storage)

  recorder.setActiveBook(BOOK)
  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  recorder.setActiveBook(BOOK)
  assert.deepEqual(recorder.pending()?.books, [BOOK])

  recorder.setActiveBook(OTHER_BOOK)
  assert.equal(recorder.pending()?.books.length, 2)
  recorder.setActiveBook(null)
  recorder.markCard(0, 'card-9')
  assert.equal(recorder.pending()?.cards, 1, 'a card without a reading context is ignored')
})

test('addReadingSeconds accumulates integers and needs an active book', () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage()
  const { recorder } = recorderWith(clock, storage)

  recorder.addReadingSeconds(30)
  assert.equal(recorder.pending(), null, 'no active book means no timing')

  recorder.setActiveBook(BOOK)
  recorder.addReadingSeconds(15)
  recorder.addReadingSeconds(15)
  recorder.addReadingSeconds(1.4)
  recorder.addReadingSeconds(1.5)
  assert.equal(recorder.pending()?.seconds, 33, 'fractions are rounded to whole seconds')

  recorder.addReadingSeconds(-5)
  recorder.addReadingSeconds(0)
  assert.equal(recorder.pending()?.seconds, 33)
  assert.equal(recorder.pending()?.day, dayKeyOf(clock.now()))
})

test('midnight rollover resets the dedupe set, re-registers the book, and keeps the old day pending', () => {
  const clock = fakeClock(new Date(2026, 5, 10, 23, 30))
  const storage = fakeStorage()
  const { recorder, calls } = recorderWith(clock, storage)

  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  recorder.addReadingSeconds(60)
  assert.equal(recorder.pending()?.day, '2026-06-10')

  clock.set(new Date(2026, 5, 11, 0, 10))
  recorder.markCard(0, 'card-1')
  assert.equal(recorder.pending()?.day, '2026-06-11', 'pending() always reports the current day')
  assert.equal(recorder.pending()?.cards, 1, 'the card was already counted on the prior day only')

  return recorder.flush().then(() => {
    assert.equal(calls.length, 2)
    assert.equal(calls[0].day, '2026-06-10', 'the earlier day is flushed first')
    assert.equal(calls[0].seconds, 60)
    assert.equal(calls[0].cards, 1)
    assert.equal(calls[1].day, '2026-06-11')
    assert.equal(calls[1].cards, 1, 'card dedupe resets at midnight')
    assert.deepEqual(calls[1].books, [BOOK], 'the active book is re-registered on the new day')
  })
})

test('flush clears pending only after a successful submit', async () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage()
  const { recorder, calls } = recorderWith(clock, storage)

  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  recorder.addReadingSeconds(30)
  await recorder.flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].seconds, 30)
  assert.equal(calls[0].cards, 1)
  assert.equal(recorder.pending(), null)
  await recorder.flush()
  assert.equal(calls.length, 1, 'a second flush has nothing to send')

  // Persist-before-submit: the dedupe set is already stored when submit runs.
  const persistedBeforeSubmit = []
  const second = createStatsRecorder({
    submit: async () => {
      persistedBeforeSubmit.push(storage.getItem(STATS_DEDUPE_KEY))
    },
    storage,
    now: clock.now,
  })
  second.setActiveBook(BOOK)
  second.markCard(0, 'card-2')
  await second.flush()
  assert.ok(persistedBeforeSubmit[0] !== null)
  const state = JSON.parse(persistedBeforeSubmit[0])
  assert.ok(state.cards.includes('book-1:0:card-2'))
})

test('a failed submit keeps the delta and the next flush retries it', async () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage()
  let failures = 1
  const calls = []
  const recorder = createStatsRecorder({
    submit: async (delta) => {
      calls.push(delta)
      if (failures > 0) {
        failures -= 1
        throw new Error('host offline')
      }
    },
    storage,
    now: clock.now,
  })

  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  recorder.addReadingSeconds(45)
  await assert.rejects(recorder.flush(), /host offline/)

  const pending = recorder.pending()
  assert.ok(pending !== null, 'the increment survives a failure')
  assert.equal(pending.seconds, 45)
  assert.equal(pending.cards, 1)
  assert.deepEqual(pending.books, [BOOK])

  // Another event merges into the same pending day before the retry.
  recorder.markCard(0, 'card-2')
  recorder.addReadingSeconds(15)
  const merged = recorder.pending()
  assert.equal(merged.seconds, 60)
  assert.equal(merged.cards, 2)

  await recorder.flush()
  assert.equal(calls.length, 2)
  assert.equal(calls[1].seconds, 60)
  assert.equal(calls[1].cards, 2)
  assert.equal(recorder.pending(), null)
})

test('pending() is null without content and reports the current day', () => {
  const clock = fakeClock(new Date(2026, 5, 10, 23, 55))
  const storage = fakeStorage()
  const { recorder } = recorderWith(clock, storage)

  assert.equal(recorder.pending(), null)
  recorder.setActiveBook(BOOK)
  const bookOnly = recorder.pending()
  assert.ok(bookOnly !== null, 'opening a book is itself a book event')
  assert.equal(bookOnly.cards, undefined)
  assert.equal(bookOnly.seconds, undefined)
  assert.deepEqual(bookOnly.books, [BOOK])
  recorder.addReadingSeconds(20)
  assert.equal(recorder.pending()?.day, '2026-06-10')
  assert.equal(recorder.pending()?.books.length, 1)

  clock.set(new Date(2026, 5, 11, 0, 5))
  assert.equal(recorder.pending()?.day, '2026-06-11', 'pending() always reports the current day')
  assert.equal(recorder.pending()?.seconds, undefined, 'the previous day’s seconds are not carried into today')
  assert.deepEqual(recorder.pending()?.books, [BOOK], 'the open book is re-registered for the new day')
})

test('a corrupt or foreign dedupe value degrades to no local memory', () => {
  const clock = fakeClock(new Date(2026, 5, 10, 9, 0))
  const storage = fakeStorage(new Map([[STATS_DEDUPE_KEY, '{not json']]))
  const { recorder } = recorderWith(clock, storage)
  recorder.setActiveBook(BOOK)
  recorder.markCard(0, 'card-1')
  assert.equal(recorder.pending()?.cards, 1)

  const yesterday = fakeStorage(new Map([[STATS_DEDUPE_KEY, JSON.stringify({
    version: 1, day: '2026-06-09', cards: ['book-1:0:card-1'], books: [BOOK],
  })]]))
  const stale = recorderWith(clock, yesterday).recorder
  stale.setActiveBook(BOOK)
  stale.markCard(0, 'card-1')
  assert.equal(stale.pending()?.cards, 1, 'a dedupe set from another day does not silence today')
})
