/**
 * Study statistics: the pure shared helpers, the host `StatsStore`, and the
 * authenticated `/stats` routes.
 *
 * Fully offline; every file lives in a temp directory and every day-sensitive
 * assertion passes an explicit `todayKey` so the suite does not care when it runs.
 *
 *   node --test tests/stats.test.mjs
 */

import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  addDaysKey,
  buildDayWindow,
  computeStreak,
  dayKeyOf,
  heatGrid,
  heatLevel,
  HEAT_LEVELS,
  isDayKey,
  STATS_WINDOW_DAYS,
  summarizeDays,
} from '../src/shared/stats.ts'
import {
  MAX_STATS_BOOKS_PER_REQUEST,
  MAX_STATS_CARDS_PER_REQUEST,
  MAX_STATS_SECONDS_PER_REQUEST,
  STATS_RETENTION_DAYS,
  StatsStore,
  validateStatsDelta,
} from '../src/server/stats.ts'
import { createFetchRoutes } from '../src/server/routes.ts'
import { Pdf2CardStore } from '../src/server/store.ts'

const TODAY = '2026-06-10'

function day(dayKey, readingSeconds = 0, cards = 0, books = []) {
  return { day: dayKey, readingSeconds, cards, books }
}

function bucketMap(...days) {
  const buckets = {}
  for (const entry of days) buckets[entry.day] = entry
  return buckets
}

async function tempRoot(label) {
  return mkdtemp(join(tmpdir(), `p2c-${label}-`))
}

test('dayKeyOf/isDayKey/addDaysKey use the local calendar and real dates', () => {
  assert.equal(dayKeyOf(new Date(2026, 0, 5, 0, 30)), '2026-01-05')
  assert.equal(dayKeyOf(new Date(2026, 11, 31, 23, 59)), '2026-12-31')

  assert.equal(isDayKey('2026-06-10'), true)
  assert.equal(isDayKey('2024-02-29'), true)
  assert.equal(isDayKey('2026-02-29'), false, '2026 is not a leap year')
  assert.equal(isDayKey('2026-13-01'), false)
  assert.equal(isDayKey('2026-6-01'), false)
  assert.equal(isDayKey('2026-06-1'), false)
  assert.equal(isDayKey('2026-06-00'), false)
  assert.equal(isDayKey('2026/06/10'), false)
  assert.equal(isDayKey(20260610), false)
  assert.equal(isDayKey(null), false)

  assert.equal(addDaysKey('2026-01-31', 1), '2026-02-01')
  assert.equal(addDaysKey('2026-12-31', 1), '2027-01-01')
  assert.equal(addDaysKey('2026-03-01', -1), '2026-02-28')
  assert.equal(addDaysKey('2024-02-28', 1), '2024-02-29')
  assert.equal(addDaysKey('2024-02-29', 1), '2024-03-01')
  assert.equal(addDaysKey('2026-06-10', -400), '2025-05-06')
  assert.equal(addDaysKey('2026-06-10', 0), '2026-06-10')
})

test('buildDayWindow zero-fills, orders old→new, and ends on today', () => {
  const buckets = bucketMap(day('2026-06-10', 120, 2, [{ id: 'b1', title: 'Book' }]), day('2026-06-08', 60))
  const days = buildDayWindow(buckets, 5, TODAY)
  assert.equal(days.length, 5)
  assert.equal(days[0].day, '2026-06-06')
  assert.deepEqual(days.map(entry => entry.day), [
    '2026-06-06', '2026-06-07', '2026-06-08', '2026-06-09', '2026-06-10',
  ])
  assert.equal(days[days.length - 1].day, TODAY)
  assert.equal(days[2].readingSeconds, 60)
  assert.equal(days[4].cards, 2)
  assert.deepEqual(days[0], { day: '2026-06-06', readingSeconds: 0, cards: 0, books: [] })
  assert.equal(buildDayWindow({}, STATS_WINDOW_DAYS, TODAY).length, STATS_WINDOW_DAYS)
  assert.equal(buildDayWindow({}, 0, TODAY).length, 1, 'a zero window still yields today')
})

test('summarizeDays sums activity and unions distinct books', () => {
  const days = buildDayWindow(bucketMap(
    day('2026-06-09', 300, 3, [{ id: 'b1', title: 'Book One' }]),
    day('2026-06-10', 200, 2, [{ id: 'b1', title: 'Book One' }, { id: 'b2', title: 'Book Two' }]),
  ), 3, TODAY)
  const totals = summarizeDays(days)
  assert.equal(totals.readingSeconds, 500)
  assert.equal(totals.cards, 5)
  assert.equal(totals.books, 2, 'the same book on two days counts once')
  assert.equal(totals.activeDays, 2)
  assert.deepEqual(summarizeDays(buildDayWindow({}, 2, TODAY)), {
    readingSeconds: 0, cards: 0, books: 0, activeDays: 0,
  })
})

test('computeStreak counts back from today and stops at a gap', () => {
  const buckets = bucketMap(day('2026-06-10', 60), day('2026-06-09', 0, 1), day('2026-06-08', 0, 0, [{ id: 'b1', title: 'B' }]))
  assert.equal(computeStreak(buckets, TODAY), 3)
  assert.equal(computeStreak(bucketMap(day('2026-06-09', 60)), TODAY), 0, 'no activity today is no streak')
  assert.equal(computeStreak(bucketMap(day('2026-06-10', 60), day('2026-06-08', 60)), TODAY), 1, 'the gap stops the run')
  assert.equal(computeStreak({}, TODAY), 0)
})

test('heatLevel thresholds and card-only days', () => {
  assert.equal(heatLevel(day(TODAY)), 0)
  assert.equal(heatLevel(day(TODAY, 0, 1)), 1, 'flipping a card alone is still activity')
  assert.equal(heatLevel(day(TODAY, 0, 0, [{ id: 'b', title: 'B' }])), 1)
  assert.equal(heatLevel(day(TODAY, 1)), 1)
  assert.equal(heatLevel(day(TODAY, 299)), 1)
  assert.equal(heatLevel(day(TODAY, 300)), 2)
  assert.equal(heatLevel(day(TODAY, 899)), 2)
  assert.equal(heatLevel(day(TODAY, 900)), 3)
  assert.equal(heatLevel(day(TODAY, 1799)), 3)
  assert.equal(heatLevel(day(TODAY, 1800)), 4)
  assert.equal(HEAT_LEVELS, 4)
})

test('heatGrid is seven rows with exactly one in-window cell per day', () => {
  const days = buildDayWindow(bucketMap(day(TODAY, 1800, 3, [{ id: 'b', title: 'B' }])), 30, TODAY)
  const grid = heatGrid(days, TODAY)
  assert.equal(grid.weekdayLabels.length, 7)
  assert.deepEqual(grid.weekdayLabels, ['一', '二', '三', '四', '五', '六', '日'])
  assert.equal(grid.monthLabels.length, grid.columns.length)
  for (const column of grid.columns) assert.equal(column.length, 7)
  const inWindow = grid.columns.flat().filter(cell => cell.day !== null)
  assert.equal(inWindow.length, 30)
  const todayCells = grid.columns.flat().filter(cell => cell.isToday)
  assert.equal(todayCells.length, 1)
  assert.equal(todayCells[0].key, TODAY)
  assert.equal(todayCells[0].level, 4)
  const placeholders = grid.columns.flat().filter(cell => cell.day === null)
  assert.ok(placeholders.every(cell => cell.key === null && cell.level === 0 && !cell.isToday))
  assert.equal(grid.columns[0].findIndex(cell => cell.day !== null), (new Date(2026, 4, 12).getDay() + 6) % 7)
  assert.equal(heatGrid([], TODAY).columns.length, 0)
})

test('validateStatsDelta accepts the documented window and rejects the rest', () => {
  const parsed = validateStatsDelta({
    day: TODAY,
    seconds: 90,
    cards: 2,
    books: [{ id: 'b1', title: 'One' }, { id: 'b1', title: 'One latest' }, { id: 'b2', title: 'Two' }],
  }, TODAY)
  assert.equal(parsed.day, TODAY)
  assert.equal(parsed.seconds, 90)
  assert.equal(parsed.books.length, 2)
  assert.deepEqual(parsed.books[0], { id: 'b1', title: 'One latest' }, 'duplicate ids keep the latest title')

  assert.equal(validateStatsDelta({ day: '2026-06-08' }, TODAY).day, '2026-06-08', 'two days of skew are allowed')
  assert.deepEqual(validateStatsDelta({ day: TODAY }, TODAY), { day: TODAY }, 'an empty delta is legal')

  assert.throws(() => validateStatsDelta({ day: '2026-06-07' }, TODAY), error => error.status === 400 && error.code === 'invalid-day')
  assert.throws(() => validateStatsDelta({ day: '2026-06-11' }, TODAY), error => error.code === 'invalid-day')
  assert.throws(() => validateStatsDelta({ day: '2026-02-30' }, TODAY), error => error.code === 'invalid-day')
  assert.throws(() => validateStatsDelta({ seconds: 10 }, TODAY), error => error.code === 'invalid-day')
  assert.throws(() => validateStatsDelta('nope', TODAY), error => error.code === 'invalid-request')
  assert.throws(() => validateStatsDelta({ day: TODAY, seconds: -1 }, TODAY), error => error.code === 'invalid-request')
  assert.throws(() => validateStatsDelta({ day: TODAY, seconds: 1.5 }, TODAY), error => error.code === 'invalid-request')
  assert.throws(
    () => validateStatsDelta({ day: TODAY, seconds: MAX_STATS_SECONDS_PER_REQUEST + 1 }, TODAY),
    error => error.code === 'invalid-request',
  )
  assert.throws(
    () => validateStatsDelta({ day: TODAY, cards: MAX_STATS_CARDS_PER_REQUEST + 1 }, TODAY),
    error => error.code === 'invalid-request',
  )
  assert.throws(() => validateStatsDelta({ day: TODAY, books: 'x' }, TODAY), error => error.code === 'invalid-request')
  assert.throws(
    () => validateStatsDelta({ day: TODAY, books: Array.from({ length: MAX_STATS_BOOKS_PER_REQUEST + 1 }, (_, index) => ({ id: `b${index}`, title: 'T' })) }, TODAY),
    error => error.code === 'invalid-request',
  )
  assert.throws(() => validateStatsDelta({ day: TODAY, books: [{ id: '', title: 'T' }] }, TODAY), error => error.code === 'invalid-request')
  assert.throws(() => validateStatsDelta({ day: TODAY, books: [{ id: 'b', title: '   ' }] }, TODAY), error => error.code === 'invalid-request')
  assert.throws(
    () => validateStatsDelta({ day: TODAY, books: [{ id: 'b', title: 'x'.repeat(201) }] }, TODAY),
    error => error.code === 'invalid-request',
  )
})

test('StatsStore treats a missing file as empty stats and does not create it', async () => {
  const root = await tempRoot('stats-empty')
  try {
    const store = new StatsStore(root)
    const stats = await store.get(7, TODAY)
    assert.equal(stats.windowDays, 7)
    assert.equal(stats.days.length, 7)
    assert.equal(stats.days[stats.days.length - 1].day, TODAY)
    assert.deepEqual(stats.today, { day: TODAY, readingSeconds: 0, cards: 0, books: [] })
    assert.deepEqual(stats.totals, { readingSeconds: 0, cards: 0, books: 0, activeDays: 0 })
    assert.equal(stats.streak, 0)
    await assert.rejects(readFile(join(root, 'stats.json'), 'utf8'), error => error.code === 'ENOENT')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('StatsStore accumulates one day and dedupes books by id', async () => {
  const root = await tempRoot('stats-add')
  try {
    const store = new StatsStore(root)
    await store.add({ day: TODAY, seconds: 60, cards: 1, books: [{ id: 'b1', title: 'First' }] }, TODAY)
    const second = await store.add({ day: TODAY, seconds: 120, cards: 2, books: [{ id: 'b1', title: 'Latest' }, { id: 'b2', title: 'Two' }] }, TODAY)
    assert.equal(second.today.readingSeconds, 180)
    assert.equal(second.today.cards, 3)
    assert.deepEqual(second.today.books, [{ id: 'b1', title: 'Latest' }, { id: 'b2', title: 'Two' }])
    assert.equal(second.streak, 1)
    assert.equal(second.totals.books, 2)

    const persisted = JSON.parse(await readFile(join(root, 'stats.json'), 'utf8'))
    assert.equal(persisted.version, 1)
    assert.equal(persisted.days[TODAY].readingSeconds, 180)

    const yesterday = await store.add({ day: '2026-06-09', seconds: 30 }, TODAY)
    assert.equal(yesterday.days[yesterday.days.length - 2].readingSeconds, 30)
    assert.equal(yesterday.streak, 2)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('StatsStore rejects invalid deltas before touching the file', async () => {
  const root = await tempRoot('stats-invalid')
  try {
    const store = new StatsStore(root)
    await assert.rejects(
      store.add({ day: '2026-06-07', seconds: 10 }, TODAY),
      error => error.status === 400 && error.code === 'invalid-day',
    )
    await assert.rejects(
      store.add({ day: TODAY, seconds: -5 }, TODAY),
      error => error.status === 400 && error.code === 'invalid-request',
    )
    await assert.rejects(readFile(join(root, 'stats.json'), 'utf8'), error => error.code === 'ENOENT')
    const stats = await store.get(30, TODAY)
    assert.equal(stats.totals.readingSeconds, 0)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('an empty delta is a no-op and leaves an existing file untouched', async () => {
  const root = await tempRoot('stats-noop')
  try {
    const store = new StatsStore(root)
    assert.equal((await store.add({ day: TODAY }, TODAY)).windowDays, STATS_WINDOW_DAYS)
    await assert.rejects(readFile(join(root, 'stats.json'), 'utf8'), error => error.code === 'ENOENT')

    await store.add({ day: TODAY, seconds: 10 }, TODAY)
    const before = await readFile(join(root, 'stats.json'), 'utf8')
    const after = await store.add({ day: TODAY, seconds: 0, cards: 0, books: [] }, TODAY)
    assert.equal(await readFile(join(root, 'stats.json'), 'utf8'), before)
    assert.equal(after.today.readingSeconds, 10)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('StatsStore trims history older than the retention window on write', async () => {
  const root = await tempRoot('stats-retain')
  try {
    const old = addDaysKey(TODAY, -STATS_RETENTION_DAYS - 1)
    const boundary = addDaysKey(TODAY, -STATS_RETENTION_DAYS)
    await writeFile(join(root, 'stats.json'), JSON.stringify({
      version: 1,
      days: {
        [old]: day(old, 10),
        [boundary]: day(boundary, 20),
        '2026-06-09': day('2026-06-09', 30),
      },
    }))
    const store = new StatsStore(root)
    await store.add({ day: TODAY, seconds: 5 }, TODAY)
    const persisted = JSON.parse(await readFile(join(root, 'stats.json'), 'utf8'))
    assert.equal(persisted.days[old], undefined)
    assert.equal(persisted.days[boundary].readingSeconds, 20)
    assert.equal(persisted.days[TODAY].readingSeconds, 5)

    const stats = await store.get(366, TODAY)
    assert.equal(stats.days[0].day, addDaysKey(TODAY, -365), 'the retention boundary sits outside the max window')
    assert.equal(stats.today.readingSeconds, 5)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('StatsStore reports corrupt, wrong-version, and bad-structure files', async () => {
  const root = await tempRoot('stats-corrupt')
  try {
    const path = join(root, 'stats.json')
    const store = new StatsStore(root)
    const expectCorrupt = () => assert.rejects(
      store.get(7, TODAY),
      (error) => {
        assert.equal(error.status, 500)
        assert.equal(error.code, 'stats-corrupt')
        assert.match(error.message, /stats\.json/)
        assert.match(error.message, /Move or delete/)
        return true
      },
    )

    await writeFile(path, '{not json')
    await expectCorrupt()
    await writeFile(path, JSON.stringify({ version: 2, days: {} }))
    await expectCorrupt()
    await writeFile(path, JSON.stringify({ version: 1, days: [] }))
    await expectCorrupt()
    await writeFile(path, JSON.stringify({ version: 1, days: { [TODAY]: { day: TODAY, readingSeconds: 'x', cards: 0, books: [] } } }))
    await expectCorrupt()
    await writeFile(path, JSON.stringify({ version: 1, days: { 'not-a-day': day('not-a-day') } }))
    await expectCorrupt()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('StatsStore clamps the window and serializes concurrent adds', async () => {
  const root = await tempRoot('stats-window')
  try {
    const store = new StatsStore(root)
    assert.equal((await store.get(0, TODAY)).windowDays, 1)
    assert.equal((await store.get(9999, TODAY)).windowDays, 366)
    assert.equal((await store.get(366, TODAY)).days.length, 366)

    await Promise.all([
      store.add({ day: TODAY, seconds: 10 }, TODAY),
      store.add({ day: TODAY, seconds: 20 }, TODAY),
      store.add({ day: TODAY, seconds: 30 }, TODAY),
    ])
    assert.equal((await store.get(1, TODAY)).today.readingSeconds, 60, 'the promise chain keeps adds from interleaving')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('the stats route serves the window, accepts a delta, and reports errors', async () => {
  const root = await tempRoot('stats-routes')
  try {
    const store = new Pdf2CardStore(root)
    const fixed = new Date(2026, 5, 10, 12, 0)
    const stats = new StatsStore(root, { now: () => fixed })
    const statsToday = dayKeyOf(fixed)
    const routes = createFetchRoutes({ store, stats })
    const byPath = new Map(routes.map(entry => [entry.path, entry]))
    const call = (path, init) => {
      const route = byPath.get(path.split('?')[0])
      assert.ok(route, `no route for ${path}`)
      return route.fetch(new Request(`http://localhost${path}`, init))
    }

    const defaultWindow = await call('/api/pdf2card/stats')
    assert.equal(defaultWindow.status, 200)
    const defaultBody = await defaultWindow.json()
    assert.equal(defaultBody.stats.windowDays, 30)
    assert.equal(defaultBody.stats.days.length, 30)
    assert.equal(defaultBody.stats.today.day, statsToday)

    const seven = await call('/api/pdf2card/stats?days=7')
    assert.equal((await seven.json()).stats.windowDays, 7)

    const nonNumeric = await call('/api/pdf2card/stats?days=nope')
    assert.equal((await nonNumeric.json()).stats.windowDays, 30, 'a non-numeric days value falls back to the default')

    for (const bad of [0, 367]) {
      const rejected = await call(`/api/pdf2card/stats?days=${bad}`)
      assert.equal(rejected.status, 400)
      assert.equal((await rejected.json()).error.code, 'invalid-window')
    }

    const head = await call('/api/pdf2card/stats?days=7', { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')

    const posted = await call('/api/pdf2card/stats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        day: statsToday,
        seconds: 90,
        cards: 1,
        books: [{ id: 'b1', title: 'Book One' }],
      }),
    })
    assert.equal(posted.status, 200)
    const postedBody = await posted.json()
    assert.equal(postedBody.stats.today.readingSeconds, 90)
    assert.equal(postedBody.stats.today.cards, 1)
    assert.equal(postedBody.stats.totals.books, 1)

    const invalidDay = await call('/api/pdf2card/stats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ day: '2026-06-07', seconds: 10 }),
    })
    assert.equal(invalidDay.status, 400)
    assert.equal((await invalidDay.json()).error.code, 'invalid-day')

    const notJson = await call('/api/pdf2card/stats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not json',
    })
    assert.equal(notJson.status, 400)
    assert.equal((await notJson.json()).error.code, 'invalid-request')

    const unmounted = createFetchRoutes({ store })
    const unmountedRoute = unmounted.find(entry => entry.path === '/api/pdf2card/stats')
    assert.ok(unmountedRoute)
    const unavailable = await unmountedRoute.fetch(new Request('http://localhost/api/pdf2card/stats'))
    assert.equal(unavailable.status, 503)
    assert.equal((await unavailable.json()).error.code, 'stats-unavailable')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
