/**
 * Behavioural checks for the preview harness, driven through the real UI.
 *
 *   node preview/verify.mjs
 *
 * Covers the original shelf/reader behaviour plus the rich question card,
 * code-figure row fidelity and internal scrolling, on-demand generation
 * (confirm → progress → success, cancel, error, regenerate), per-card notes,
 * the study-statistics board and its heatmap, curated/auto badges, and 360px
 * horizontal overflow.
 */
import { launchBrowser } from './browser.mjs'
import { FIRST_RICH_CARD, GENERATED_CARDS, GREENHOUSE_BOOK } from './fixtures.ts'
import { startPreviewServer } from './server.mjs'

const card01 = FIRST_RICH_CARD
const bookId = GREENHOUSE_BOOK.id
const takeawayPage = GREENHOUSE_BOOK.chapters[0].cards[1].page
const richPage = card01.officialCode.pages[0]
const curatedCardId = GREENHOUSE_BOOK.chapters[3].cards[0].id
const generatedCard = GENERATED_CARDS[0]

const server = await startPreviewServer()
const browser = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 430, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(error.message))

let passed = 0
function check(name, condition, detail = '') {
  if (!condition) throw new Error(`FAILED: ${name}${detail === '' ? '' : ` — ${detail}`}`)
  passed += 1
  console.log(`PASS ${name}`)
}

const readStore = () => page.evaluate(() => {
  const raw = localStorage.getItem('pdf2card.progress.v1')
  return raw === null ? null : JSON.parse(raw)
})

const readNotes = () => page.evaluate(() => {
  const raw = localStorage.getItem('pdf2card.notes.v1')
  return raw === null ? null : JSON.parse(raw)
})

const codeTexts = selector => page.$$eval(selector, elements => (
  elements.map(element => element.textContent ?? '')
))

/** Today's tile value by visible label; throws if the board is not drawn. */
const todayTile = async label => (
  await page.locator('.p2c-stats-tile', { has: page.locator('.p2c-stats-tile-label', { hasText: label }) })
    .locator('.p2c-stats-tile-value')
    .innerText()
).trim()

/** The card number inside 今日卡片, so increments are asserted numerically. */
const todayCards = async () => {
  const match = /(\d+)/.exec(await todayTile('今日卡片'))
  return match === null ? -1 : Number(match[1])
}

const openNotes = async () => {
  const textarea = page.locator('.p2c-note-input')
  if (!(await textarea.isVisible().catch(() => false))) {
    await page.locator('.p2c-recall summary').click()
  }
  await page.waitForSelector('.p2c-note-input', { state: 'visible' })
}

try {
  await page.goto(`${server.origin}/index.html`, { waitUntil: 'networkidle' })

  // ---- shelf + resume -----------------------------------------------------
  await page.waitForSelector('.p2c-book')
  check('shelf lists two books', await page.locator('.p2c-book').count() === 2)
  check('shelf count badge', (await page.locator('.p2c-count').innerText()).includes('2 本'))
  check('shelf shows saved progress', (await page.locator('.p2c-progress-label').first().innerText()).includes('已读 25%'))

  // ---- study statistics: board, seed, heatmap -----------------------------
  await page.waitForSelector('.p2c-stats')
  await page.waitForSelector('.p2c-heat-cell')
  check('shelf shows the 学习统计 board', (await page.locator('.p2c-stats-title').innerText()) === '学习统计')
  check('stats header states the 30-day window', (await page.locator('.p2c-stats-window').innerText()).includes('近 30 天'))

  const tileValues = await page.evaluate(() => {
    const tiles = {}
    for (const tile of document.querySelectorAll('.p2c-stats-tile')) {
      const label = tile.querySelector('.p2c-stats-tile-label')?.textContent?.trim() ?? ''
      const value = tile.querySelector('.p2c-stats-tile-value')?.textContent?.trim() ?? ''
      if (label !== '') tiles[label] = value
    }
    return tiles
  })
  const heatCells = await page.evaluate(() => (
    [...document.querySelectorAll('.p2c-heat-cell')].map((cell) => {
      const classes = [...cell.classList]
      return {
        title: cell.getAttribute('title'),
        level: classes.find(name => /^is-[0-4]$/.test(name)) ?? '',
        today: classes.includes('is-today'),
        out: classes.includes('is-out'),
      }
    })
  ))

  const inWindow = heatCells.filter(cell => !cell.out)
  check('heatmap has exactly 30 in-window cells', inWindow.length === 30, String(inWindow.length))
  check('heatmap has exactly one today cell', heatCells.filter(cell => cell.today).length === 1)

  const todayCell = heatCells.find(cell => cell.today)
  check('today cell carries a tooltip', todayCell !== undefined && todayCell.title !== null)
  const todayTitle = todayCell?.title ?? '今天'
  // The tiles must agree with the today cell's own tooltip, so this comparison
  // never hardcodes a seed number that a later fixture edit could break.
  const seededReading = /读了 ([^·]+?) ·/.exec(todayTitle)?.[1] ?? ''
  const seededCards = /· (\d+) 张卡/.exec(todayTitle)?.[1] ?? ''
  const seededBooks = /(\d+) 本书/.exec(todayTitle)?.[1] ?? ''
  check('today reading tile matches the today tooltip', tileValues['今日阅读'] === seededReading, JSON.stringify(tileValues))
  check('today cards tile matches the today tooltip', tileValues['今日卡片'] === `${seededCards} 张`, `${tileValues['今日卡片']} vs ${seededCards}`)
  check('today books tile matches the today tooltip', tileValues['今日书目'] === `${seededBooks} 本`, `${tileValues['今日书目']} vs ${seededBooks}`)

  const activeCells = inWindow.filter(cell => cell.title !== null && !cell.title.endsWith('没有阅读'))
  check(
    'every active heat cell is at least is-1',
    activeCells.length > 0 && activeCells.every(cell => cell.level !== 'is-0'),
    JSON.stringify(activeCells.map(cell => cell.level)),
  )
  const longDay = heatCells.find(cell => (cell.title ?? '').includes('45 分钟'))
  check('the seeded 45-minute day is is-4', longDay !== undefined && longDay.level === 'is-4', JSON.stringify(longDay))
  const legendText = (await page.locator('.p2c-heat-legend').innerText()).replace(/\s+/g, '')
  check('heat legend runs 少 → 多', legendText.startsWith('少') && legendText.endsWith('多'), legendText)
  const totalsText = (await page.locator('.p2c-stats-totals').innerText()).replace(/\s+/g, ' ')
  check(
    'totals line lists the window, cards, and books',
    totalsText.includes('近 30 天') && totalsText.includes('张卡') && totalsText.includes('本书'),
    totalsText,
  )

  // ---- study statistics: compact height + collapse -------------------------
  const expandedHeight = await page.locator('.p2c-stats').evaluate(el => el.getBoundingClientRect().height)
  check(
    'compact board is about half the former height',
    expandedHeight >= 180 && expandedHeight <= 260,
    String(expandedHeight),
  )
  check(
    'board starts expanded with a labelled toggle',
    await page.locator('.p2c-stats-toggle').getAttribute('aria-expanded') === 'true'
      && await page.locator('.p2c-stats-body').isVisible(),
  )

  await page.locator('.p2c-stats-toggle').click()
  await page.waitForSelector('.p2c-stats.is-collapsed')
  const collapsed = await page.evaluate(() => {
    const board = document.querySelector('.p2c-stats')
    const body = document.querySelector('.p2c-stats-body')
    const summary = document.querySelector('.p2c-stats-summary')
    const toggle = document.querySelector('.p2c-stats-toggle')
    return {
      height: board === null ? null : board.getBoundingClientRect().height,
      bodyHidden: body === null ? null : body.hidden,
      summary: summary === null ? '' : (summary.textContent ?? ''),
      summaryVisible: summary !== null && summary.getBoundingClientRect().height > 0,
      expanded: toggle === null ? null : toggle.getAttribute('aria-expanded'),
      stored: localStorage.getItem('pdf2card.stats.collapsed.v1'),
    }
  })
  check('collapsing hides the tiles and heatmap', collapsed.bodyHidden === true)
  check(
    'collapsed board is one abbreviated summary line',
    collapsed.height !== null
      && collapsed.height <= 60
      && collapsed.summaryVisible
      && collapsed.summary.includes('今日')
      && collapsed.summary.includes('张卡'),
    JSON.stringify(collapsed),
  )
  check('collapsed toggle reports aria-expanded=false', collapsed.expanded === 'false')
  check('collapse preference is persisted', collapsed.stored === '1', String(collapsed.stored))

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.p2c-stats')
  check('collapsed board survives reload', await page.locator('.p2c-stats.is-collapsed').count() === 1)
  check(
    'abbreviated summary survives reload',
    (await page.locator('.p2c-stats-summary').innerText()).includes('今日'),
  )
  await page.locator('.p2c-stats-toggle').click()
  await page.waitForSelector('.p2c-stats.is-collapsed', { state: 'detached' })
  await page.waitForSelector('.p2c-stats-tile')
  check(
    'expanding restores the full board and clears the preference',
    await page.locator('.p2c-stats-tile').count() === 3
      && await page.evaluate(() => localStorage.getItem('pdf2card.stats.collapsed.v1')) === null,
  )

  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-paper-card')
  check('reader opens saved card', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '2 / 4')

  // ---- keyboard card navigation ------------------------------------------
  await page.locator('.p2c-paper-card').focus()
  await page.keyboard.press('ArrowRight')
  check('ArrowRight advances card', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '3 / 4')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  check('ArrowLeft moves back', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '1 / 4')
  await page.keyboard.press('ArrowLeft')
  check('ArrowLeft disabled at first card', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '1 / 4')
  await page.keyboard.press('ArrowRight')
  check('card restored to 2 / 4', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '2 / 4')

  // ---- mode toggle preserves chapter + card -------------------------------
  await page.getByRole('button', { name: '原文', exact: true }).click()
  await page.waitForSelector('.p2c-article-title')
  check('original keeps chapter', await page.locator('.p2c-chapter-select').inputValue() === '0')
  await page.waitForFunction(() => {
    const el = document.querySelector('.p2c-reader-scroll')
    return el !== null && el.scrollTop > 40
  })
  check('original scrolled to card page', true)

  let store = await readStore()
  check('progress persisted mode', store?.books?.[bookId]?.mode === 'original')
  check('progress persisted card', store?.books?.[bookId]?.cardIndex === 1)
  check('progress lastBookId', store?.lastBookId === bookId)

  await page.getByRole('button', { name: '回到卡片', exact: true }).first().click()
  await page.waitForSelector('.p2c-paper-card')
  check('toggle back preserves card', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '2 / 4')

  // ---- citation page jump -------------------------------------------------
  await page.setViewportSize({ width: 430, height: 430 })
  await page.getByRole('button', { name: '上一张卡片', exact: true }).click()
  const citation = page.locator('.p2c-excerpt')
  const firstCitedPage = citation.getByRole('button', { name: '跳到原文第 1 页', exact: true })
  const secondCitedPage = citation.getByRole('button', { name: '跳到原文第 2 页', exact: true })
  await page.locator('.p2c-paper-card').focus()
  await page.keyboard.press('Tab')
  check('Tab reaches the first cited page', await firstCitedPage.evaluate(button => button === document.activeElement))
  await page.keyboard.press('Tab')
  check('Tab reaches the second cited page', await secondCitedPage.evaluate(button => button === document.activeElement))

  await page.locator('.p2c-reader-scroll').evaluate(scroller => {
    scroller.addEventListener('scrollend', () => {
      if (scroller.querySelector('.p2c-original') !== null) scroller.dataset.citationScrollEnded = 'true'
    }, { signal: AbortSignal.timeout(5_000) })
  })
  await page.keyboard.press('Enter')
  const settledScroll = page.locator('.p2c-reader-scroll[data-citation-scroll-ended="true"]')
  const markerOffset = await settledScroll.evaluate(scroller => {
    const marker = scroller.querySelector('.p2c-original [data-page="2"]')
    if (marker === null) return null
    const desiredTop = marker.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 6
    const expectedTop = Math.max(0, Math.min(desiredTop, scroller.scrollHeight - scroller.clientHeight))
    return scroller.scrollTop - expectedTop
  }, undefined, { timeout: 5_000 })
  check('quote page button settles on its own page instead of the card’s first page', markerOffset !== null && Math.abs(markerOffset) < 12, String(markerOffset))
  await page.getByRole('button', { name: '回到卡片', exact: true }).first().click()
  check('returning from a cited page preserves the card', (await page.locator('.p2c-card-counter').innerText()).trim() === '1 / 4')
  await page.setViewportSize({ width: 430, height: 900 })
  await page.getByRole('button', { name: '下一张卡片', exact: true }).click()

  // ---- explicit source jump ----------------------------------------------
  await page.locator('.p2c-card-actions').getByRole('button', { name: /查看原文/ }).click()
  await page.waitForSelector('.p2c-article-title')
  await page.waitForFunction(() => {
    const el = document.querySelector('.p2c-reader-scroll')
    return el !== null && el.scrollTop > 40
  })
  check('查看原文 jumps into article', true)
  await page.waitForTimeout(800)
  const markerTop = await page.evaluate((sourcePage) => {
    const scroller = document.querySelector('.p2c-reader-scroll')
    const marker = document.querySelector(`[data-page="${sourcePage}"]`)
    if (scroller === null || marker === null) return null
    return Math.abs(marker.getBoundingClientRect().top - scroller.getBoundingClientRect().top)
  }, takeawayPage)
  check('takeaway source marker is near the viewport top', markerTop !== null && markerTop < 80, String(markerTop))

  // ---- back to shelf, delete confirm -------------------------------------
  await page.locator('.p2c-reader-toolbar').getByRole('button', { name: '返回书架' }).click()
  await page.waitForSelector('.p2c-book')
  check('back returns to shelf', await page.locator('.p2c-book').count() === 2)

  // ---- study statistics: a card mark lands in today's tile ----------------
  // Let the first reading session's debounced flush settle before sampling,
  // otherwise a late batch would look like a second increment.
  await page.waitForTimeout(1_200)
  const cardsBefore = await todayCards()
  check('shelf board exposes today card tile', cardsBefore >= 0, String(cardsBefore))
  await page.evaluate(() => { window.__p2cLastStats = undefined })
  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-reader')
  // The previous session left the book in original mode; cards mode is where
  // card marks are recorded.
  await page.getByRole('button', { name: '卡片', exact: true }).click()
  await page.waitForSelector('.p2c-paper-card')
  // Chapter 2 is untouched by the earlier reading session, so its first card is
  // guaranteed to be a fresh mark rather than one the recorder already deduped.
  await page.selectOption('.p2c-chapter-select', '1')
  await page.waitForSelector('.p2c-paper-card')
  // The hook debounces a flush by 500ms; give the request time to land.
  await page.waitForFunction(() => window.__p2cLastStats !== undefined, { timeout: 3_000 })
  const marked = await page.evaluate(() => window.__p2cLastStats)
  check('card view submits a stats delta with cards: 1', marked?.cards === 1, JSON.stringify(marked))
  await page.locator('.p2c-reader-toolbar').getByRole('button', { name: '返回书架' }).click()
  await page.waitForSelector('.p2c-stats-tile')
  await page.waitForFunction(
    expected => {
      const tile = [...document.querySelectorAll('.p2c-stats-tile')]
        .find(node => node.querySelector('.p2c-stats-tile-label')?.textContent?.trim() === '今日卡片')
      return tile?.querySelector('.p2c-stats-tile-value')?.textContent?.trim() === expected
    },
    `${cardsBefore + 1} 张`,
    { timeout: 3_000 },
  )
  check('one new card increments 今日卡片', await todayCards() === cardsBefore + 1, `${cardsBefore} -> ${await todayCards()}`)

  // Re-viewing the same card must not count again (dedupe lives in the recorder,
  // and the saved position reopens onto that very chapter).
  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-paper-card')
  await page.waitForTimeout(1_200)
  await page.locator('.p2c-reader-toolbar').getByRole('button', { name: '返回书架' }).click()
  await page.waitForSelector('.p2c-stats-tile')
  await page.waitForTimeout(300)
  check('re-viewing the same card does not recount', await todayCards() === cardsBefore + 1, `still ${await todayCards()}`)

  await page.locator('.p2c-book-delete').first().click()
  await page.waitForSelector('.p2c-delete-confirm')
  const focusedText = await page.evaluate(() => document.activeElement?.textContent ?? '')
  check('confirm focuses cancel', focusedText.includes('取消'), focusedText)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.p2c-delete-confirm', { state: 'detached', timeout: 2_000 })
  check('Escape closes confirm', await page.locator('.p2c-delete-confirm').count() === 0)

  await page.locator('.p2c-book-delete').first().click()
  await page.locator('.p2c-delete-confirm').getByRole('button', { name: '删除', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('.p2c-book').length === 1)
  check('delete removes the row', await page.locator('.p2c-book').count() === 1)
  store = await readStore()
  check('delete forgets saved progress', store?.books?.[bookId] === undefined)

  // ---- import + auto-open -------------------------------------------------
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.p2c-book')
  await page.locator('.p2c-file-input').setInputFiles({
    name: 'sample-paper.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\npreview'),
  })
  await page.waitForSelector('.p2c-import-banner')
  check(
    'import banner explains parsing',
    (await page.locator('.p2c-import-banner').innerText()).includes('正在解析 PDF，拆章并生成卡片'),
  )
  await page.waitForSelector('.p2c-reader', { timeout: 8_000 })
  check('import opens the new book', (await page.locator('.p2c-reader-title').innerText()).includes('sample-paper'))
  await page.locator('.p2c-reader-toolbar').getByRole('button', { name: '返回书架' }).click()
  await page.waitForSelector('.p2c-book')
  check('imported book joins the shelf', await page.locator('.p2c-book').count() === 3)

  // ---- empty / loading / error -------------------------------------------
  await page.selectOption('.preview-select', 'empty')
  await page.waitForSelector('.p2c-dropzone')
  check('empty state dropzone', await page.locator('.p2c-dropzone').count() === 1)
  check('empty count badge', (await page.locator('.p2c-count').innerText()).includes('0 本'))

  await page.selectOption('.preview-select', 'loading')
  await page.waitForSelector('.p2c-skeleton-row')
  check('loading skeleton', await page.locator('.p2c-skeleton-row').count() === 3)

  await page.selectOption('.preview-select', 'error')
  await page.waitForSelector('.p2c-error-panel')
  check('error panel', (await page.locator('.p2c-error-title').innerText()).includes('书架读取失败'))
  await page.getByRole('button', { name: '重新加载' }).click()
  await page.waitForSelector('.p2c-skeleton-row')
  await page.waitForSelector('.p2c-error-panel')
  check('retry recovers into the same state', true)

  // ---- study statistics: inline error, retry, 360px fit -------------------
  await page.selectOption('.preview-select', 'stats-error')
  await page.waitForSelector('.p2c-book')
  await page.waitForSelector('.p2c-stats-error')
  check('stats error renders inline and keeps the shelf', await page.locator('.p2c-book').count() === 2
    && (await page.locator('.p2c-stats-error-text').innerText()).includes('统计'))
  check(
    'stats error is not a full-screen error panel',
    await page.locator('.p2c-error-panel').count() === 0,
  )
  check(
    'stats error offers retry and dismiss',
    await page.locator('.p2c-stats-error').getByRole('button', { name: '重试', exact: true }).count() === 1
      && await page.locator('.p2c-stats-error').getByRole('button', { name: '关闭统计提示' }).count() === 1,
  )
  await page.locator('.p2c-stats-error').getByRole('button', { name: '重试', exact: true }).click()
  await page.waitForSelector('.p2c-stats-error', { state: 'detached', timeout: 3_000 })
  await page.waitForSelector('.p2c-stats-tile')
  check('retrying the stats read recovers the board', await page.locator('.p2c-stats-tile').count() === 3)

  await page.setViewportSize({ width: 360, height: 800 })
  await page.waitForTimeout(350)
  const statsNarrow = await page.evaluate(() => {
    const root = document.querySelector('.p2c-root')
    const board = document.querySelector('.p2c-stats')
    const tiles = document.querySelector('.p2c-stats-tiles')
    const grid = document.querySelector('.p2c-heat-grid')
    return {
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      root: root === null ? null : root.scrollWidth - root.clientWidth,
      board: board === null ? null : board.getBoundingClientRect().width,
      tileColumns: tiles === null ? 0 : getComputedStyle(tiles).gridTemplateColumns.split(' ').length,
      gap: grid === null ? null : Number.parseFloat(getComputedStyle(grid).gap),
    }
  })
  check(
    'stats board has no horizontal overflow at 360px',
    statsNarrow.document <= statsNarrow.viewport + 1 && (statsNarrow.root ?? 0) <= 1,
    JSON.stringify(statsNarrow),
  )
  check(
    'three tiles stay on one row at 360px',
    statsNarrow.tileColumns === 3,
    JSON.stringify(statsNarrow),
  )
  check('heat gap shrinks to 3px under 380px', statsNarrow.gap === 3, String(statsNarrow.gap))
  check('stats board is visible at 360px', await page.locator('.p2c-stats').isVisible())
  await page.setViewportSize({ width: 430, height: 900 })

  // ---- rich card: fields, figures, details -------------------------------
  await page.selectOption('.preview-select', 'rich')
  await page.waitForSelector('.p2c-rich-card')

  check('rich chapter meta', (await page.locator('.p2c-cards-meta').innerText()).replace(/\s+/g, ' ').includes('第 4 章 · 6 张卡片'))
  const eyebrow = (await page.locator('.p2c-rich-eyebrow').innerText()).replace(/\s+/g, ' ')
  check('rich eyebrow', eyebrow.includes('第 4 章 / 卡片 01 · 理解原理'), eyebrow)
  check('rich origin badge', await page.locator('.p2c-origin-badge').innerText() === '手写')
  check('rich nav chip', await page.locator('.p2c-nav-chip').innerText() === card01.nav)
  const richIndex = (await page.locator('.p2c-rich-eyebrow .p2c-card-index').innerText()).replace(/\s+/g, ' ')
  check('rich card index', richIndex === '1 / 6', richIndex)
  check('rich question', await page.locator('.p2c-rich-question').innerText() === card01.question)
  check('rich card face', await page.locator('.p2c-rich-lead').innerText() === card01.cardFace)
  check('curated chapter badge', await page.locator('.p2c-chapter-badge.is-curated').innerText() === '手写精读')
  check('curated chapter has no generation callout', await page.locator('.p2c-gen-callout').count() === 0)

  const figureOrder = await page.evaluate(() => {
    const official = document.querySelector('.p2c-code-official')
    const fresh = document.querySelector('.p2c-code-new')
    if (official === null || fresh === null) return null
    return {
      officialTop: official.getBoundingClientRect().top,
      newTop: fresh.getBoundingClientRect().top,
    }
  })
  check(
    'official code figure renders before the new example',
    figureOrder !== null && figureOrder.officialTop < figureOrder.newTop,
    JSON.stringify(figureOrder),
  )
  check(
    'official code caption + source note',
    (await page.locator('.p2c-code-official .p2c-code-caption').innerText()) === card01.officialCode.caption
      && (await page.locator('.p2c-code-official .p2c-code-source').innerText()) === card01.officialCode.sourceNote,
  )
  const officialRows = await codeTexts('.p2c-code-official .p2c-code-text')
  const expectedOfficial = card01.officialCode.code.split('\n')
  check(
    'official code row count equals code.split lines',
    officialRows.length === expectedOfficial.length,
    `${officialRows.length} !== ${expectedOfficial.length}`,
  )
  check('official code rows preserve every line', officialRows.every((line, index) => line === expectedOfficial[index]))
  check('official provenance badge', await page.locator('.p2c-prov-badge').first().innerText() === card01.officialCode.provenanceLabel)
  const newRows = await codeTexts('.p2c-code-new .p2c-code-text')
  const expectedNew = card01.newExample.code.split('\n')
  check(
    'new example row count equals code.split lines',
    newRows.length === expectedNew.length,
    `${newRows.length} !== ${expectedNew.length}`,
  )
  check('new example keeps blank/whitespace rows', newRows.every((line, index) => line === (expectedNew[index] === '' ? '\u00a0' : expectedNew[index])))
  check(
    'new example prose follows its figure',
    (await page.locator('.p2c-code-new + .p2c-code-note').innerText()) === card01.newExample.prose,
  )

  const detailsOpen = await page.locator('.p2c-rich-details').evaluateAll(elements => elements.map(element => element.open))
  check('details expanded by default', detailsOpen.length === 2 && detailsOpen.every(open => open === true), JSON.stringify(detailsOpen))

  const detailHeadings = await page.locator('.p2c-detail-heading').allInnerTexts()
  check('argument details headings', JSON.stringify(detailHeadings) === JSON.stringify(['作者的论证', '书中例子', '新例子']), JSON.stringify(detailHeadings))
  const detailBodies = await page.locator('.p2c-detail-body').allInnerTexts()
  check('argument details carry expansion/book example/new prose', detailBodies[0] === card01.expansion && detailBodies[1] === card01.bookExample && detailBodies[2] === card01.newExample.prose)

  await openNotes()
  check('recall prompt rendered', await page.locator('.p2c-recall-prompt').innerText() === card01.recall)
  check('note textarea labelled 我的理解', (await page.locator('.p2c-note-label').innerText()).includes('我的理解'))
  check('footer 回原书', (await page.locator('.p2c-backbook').innerText()).replace(/\s+/g, ' ').includes(`回原书 ${card01.backToBook.text.replace(' · ', ' ')}`))
  const pagePills = await page.locator('.p2c-rich-footer .p2c-page-pill').allInnerTexts()
  check('footer page pills', JSON.stringify(pagePills) === JSON.stringify(card01.backToBook.pages.map(page => `p.${page}`)), JSON.stringify(pagePills))
  check('rich 查看原文 uses official page', (await page.locator('.p2c-rich-jump').innerText()).replace(/\s+/g, ' ').includes(`查看原文 · p.${richPage}`))

  await page.locator('.p2c-rich-jump').click()
  await page.waitForSelector('.p2c-article-title')
  await page.waitForTimeout(900)
  const richMarkerTop = await page.evaluate((sourcePage) => {
    const scroller = document.querySelector('.p2c-reader-scroll')
    const marker = document.querySelector(`[data-page="${sourcePage}"]`)
    if (scroller === null || marker === null) return null
    return Math.abs(marker.getBoundingClientRect().top - scroller.getBoundingClientRect().top)
  }, richPage)
  check('rich 查看原文 jumps to the official code page', richMarkerTop !== null && richMarkerTop < 90, String(richMarkerTop))

  // ---- code pane scrolls internally at 360px -----------------------------
  await page.setViewportSize({ width: 360, height: 800 })
  await page.selectOption('.preview-select', 'rich')
  await page.waitForSelector('.p2c-rich-card')
  const codeMetrics = await page.evaluate(() => {
    const pre = document.querySelector('.p2c-code-official .p2c-code-pre')
    const root = document.querySelector('.p2c-root')
    if (pre === null || root === null) return null
    pre.scrollLeft = 90
    return {
      scrollWidth: pre.scrollWidth,
      clientWidth: pre.clientWidth,
      scrollLeft: pre.scrollLeft,
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      root: root.scrollWidth - root.clientWidth,
    }
  })
  check(
    'official code pane scrolls internally',
    codeMetrics !== null && codeMetrics.scrollWidth > codeMetrics.clientWidth && codeMetrics.scrollLeft > 0,
    JSON.stringify(codeMetrics),
  )
  check(
    'rich document has no horizontal overflow at 360px',
    codeMetrics !== null && codeMetrics.document <= codeMetrics.viewport + 1 && codeMetrics.root <= 1,
    JSON.stringify(codeMetrics),
  )
  check('code font stays legible at 360px', await page.evaluate(() => {
    const pre = document.querySelector('.p2c-code-official .p2c-code-pre')
    return pre === null ? 0 : Number.parseFloat(getComputedStyle(pre).fontSize)
  }) >= 11)

  // ---- auto fallback still renders ---------------------------------------
  await page.setViewportSize({ width: 430, height: 900 })
  await page.selectOption('.preview-select', 'cards')
  await page.waitForSelector('.p2c-paper-card')
  check('auto fallback keeps takeaway layout', await page.locator('.p2c-rich-card').count() === 0 && await page.locator('.p2c-card-front').isVisible())
  check('auto fallback shows excerpt', await page.locator('.p2c-excerpt').isVisible())
  check(
    'auto fallback exposes the same understanding section',
    await page.locator('.p2c-understanding-inline .p2c-note-input').isVisible()
      && (await page.locator('.p2c-understanding-title').innerText()) === '用自己的话说一遍',
  )
  check('auto fallback keeps 查看原文', (await page.getByRole('button', { name: /查看原文/ }).count()) > 0)

  // ---- notes persist across cards, chapters, reload ----------------------
  await page.selectOption('.preview-select', 'rich')
  await page.waitForSelector('.p2c-rich-card')
  await openNotes()
  const firstNote = '仪表断开时记待测，恢复后把实测值写进对应的观测时段。'
  await page.locator('.p2c-note-input').fill(firstNote)
  await page.waitForTimeout(120)
  const notesStore = await readNotes()
  check(
    'note key is bookId:chapterIndex:cardId',
    notesStore?.notes?.[`${bookId}:3:${curatedCardId}`] === firstNote,
    JSON.stringify(notesStore),
  )

  await page.getByRole('button', { name: '下一张卡片', exact: true }).click()
  await openNotes()
  check('another card has its own empty note', await page.locator('.p2c-note-input').inputValue() === '')
  await page.locator('.p2c-note-input').fill('第二张卡的笔记')
  await page.waitForTimeout(100)

  await page.getByRole('button', { name: '上一张卡片', exact: true }).click()
  await openNotes()
  check('note restored across card switch', await page.locator('.p2c-note-input').inputValue() === firstNote)

  await page.selectOption('.p2c-chapter-select', '0')
  await page.waitForSelector('.p2c-paper-card')
  await page.selectOption('.p2c-chapter-select', '3')
  await page.waitForSelector('.p2c-rich-card')
  await openNotes()
  check('note restored across chapter switch', await page.locator('.p2c-note-input').inputValue() === firstNote)

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.p2c-book')
  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-paper-card')
  await page.selectOption('.p2c-chapter-select', '3')
  await page.waitForSelector('.p2c-rich-card')
  await openNotes()
  check('note restored after reload', await page.locator('.p2c-note-input').inputValue() === firstNote)

  await page.evaluate(() => { localStorage.setItem('pdf2card.notes.v1', '{not json') })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForSelector('.p2c-book')
  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-paper-card')
  await page.selectOption('.p2c-chapter-select', '3')
  await page.waitForSelector('.p2c-rich-card')
  await openNotes()
  check('corrupt notes JSON degrades to empty', await page.locator('.p2c-note-input').inputValue() === '')

  // ---- understanding review: save a round, show AI feedback, save another --
  await openNotes()
  const firstRound = '仪表断开时可以把读数写成零，曲线就不会断开。'
  await page.locator('.p2c-note-input').fill(firstRound)
  await page.locator('.p2c-note-submit').click()
  await page.waitForSelector('.p2c-eval-summary', { state: 'visible' })
  check('one saved round after submit', await page.locator('.p2c-note-attempt').count() === 1)
  check('verdict badge rendered', (await page.locator('.p2c-verdict').first().innerText()) === '部分准确')
  check('evaluation summary rendered', (await page.locator('.p2c-eval-summary').innerText()).includes('缺测会影响图表'))
  check('evaluation deviations rendered', (await page.locator('.p2c-eval-deviations').innerText()).includes('仪表断开时可以把读数写成零'))
  check('evaluation suggestion rendered', (await page.locator('.p2c-eval-suggestion').innerText()).includes('下一次'))
  check('draft cleared after save', await page.locator('.p2c-note-input').inputValue() === '')
  const lastEvaluate = await page.evaluate(() => window.__p2cLastEvaluate ?? null)
  check(
    'review request carries card and attempt ids',
    lastEvaluate !== null
      && lastEvaluate.cardId === curatedCardId
      && typeof lastEvaluate.attemptId === 'string'
      && lastEvaluate.attemptId.length > 0,
    JSON.stringify(lastEvaluate),
  )

  const secondRound = '断开时保留空值和时间，恢复后把第一条实测值按观测时间记入曲线。'
  await page.locator('.p2c-note-input').fill(secondRound)
  await page.locator('.p2c-note-submit').click()
  await page.waitForFunction(() => (
    document.querySelectorAll('.p2c-note-attempt').length === 2
    && document.querySelectorAll('.p2c-eval-summary').length === 2
  ))
  const rounds = await page.locator('.p2c-note-round').allInnerTexts()
  check('history keeps every round, newest first', JSON.stringify(rounds) === JSON.stringify(['第 2 次', '第 1 次']), JSON.stringify(rounds))
  check('second attempt keeps its own text', (await page.locator('.p2c-note-answer').first().innerText()) === secondRound)
  check('second review rendered', (await page.locator('.p2c-eval-summary').count()) === 2)

  // ---- generation: confirm, background progress, chapter switch, cancel --
  await page.selectOption('.preview-select', 'auto')
  await page.waitForSelector('.p2c-gen-callout')
  const calloutText = (await page.locator('.p2c-gen-callout').innerText()).replace(/\s+/g, ' ')
  check('auto chapter shows compact callout', calloutText.includes('这章还是速读卡 · 用当前模型生成 4–8 张问答精读卡'), calloutText)
  const oldFront = await page.locator('.p2c-card-front').first().innerText()
  await page.evaluate(() => { window.__p2cGenerateCalls = 0; window.__p2cLastGenerate = undefined })

  await page.getByRole('button', { name: '生成精读卡' }).click()
  await page.waitForSelector('.p2c-gen-confirm')
  const confirmText = (await page.locator('.p2c-gen-confirm').innerText()).replace(/\s+/g, ' ')
  check('confirmation explains model + chars + privacy', confirmText.includes('当前 DSH 模型') && confirmText.includes('字') && confirmText.includes('PDF 文件、阅读进度和笔记都留在本机'), confirmText)
  check('confirmation promises background execution', confirmText.includes('后台进行') && confirmText.includes('切到别的章节或回到书架都不会中断'), confirmText)
  check('no API call before confirmation', await page.evaluate(() => window.__p2cGenerateCalls ?? 0) === 0)
  check('old cards stay while confirming', await page.locator('.p2c-card-front').first().innerText() === oldFront)
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await page.waitForSelector('.p2c-gen-callout')
  check('cancel from confirmation keeps old cards', await page.locator('.p2c-card-front').first().innerText() === oldFront && await page.evaluate(() => window.__p2cGenerateCalls ?? 0) === 0)

  await page.getByRole('button', { name: '生成精读卡' }).click()
  await page.getByRole('button', { name: '开始生成' }).click()
  await page.waitForSelector('.p2c-gen-running')
  const request = await page.evaluate(() => window.__p2cLastGenerate)
  check(
    'generate request carries bookId/chapterIndex/sessionId',
    request?.bookId === bookId && request?.chapterIndex === 1 && request?.sessionId === 'preview-session',
    JSON.stringify(request),
  )
  check(
    'toolbar task badge counts the running job',
    (await page.locator('.p2c-reader-toolbar .p2c-task-badge').innerText()) === '1',
  )

  await page.waitForTimeout(1_100)
  const runningText = (await page.locator('.p2c-gen-running').innerText()).replace(/\s+/g, ' ')
  check('progress shows spinner, elapsed seconds, model', (await page.locator('.p2c-gen-running .p2c-spinner').count()) === 1 && /已用 1 秒/.test(runningText) && runningText.includes('当前 DSH 模型'), runningText)
  check('running copy says the job survives navigation', runningText.includes('切到别的章节或回到书架'), runningText)

  await page.locator('.p2c-reader-toolbar .p2c-task-trigger').click()
  await page.waitForSelector('.p2c-task-panel')
  const runningTask = (await page.locator('.p2c-task-row.is-running').innerText()).replace(/\s+/g, ' ')
  check('task drawer lists the running chapter', runningTask.includes('第 2 章') && runningTask.includes('生成中'), runningTask)
  check('task drawer explains background execution', (await page.locator('.p2c-task-sub').innerText()).includes('后台运行'), await page.locator('.p2c-task-sub').innerText())
  await page.getByRole('button', { name: '关闭生成任务' }).click()
  await page.waitForSelector('.p2c-task-panel', { state: 'detached' })

  // Switching away used to abort the fetch; now a strip keeps the job visible.
  await page.selectOption('.p2c-chapter-select', '0')
  await page.waitForSelector('.p2c-reader-taskline')
  const taskLine = (await page.locator('.p2c-reader-taskline').innerText()).replace(/\s+/g, ' ')
  check('switching chapters keeps a running-task strip', taskLine.includes('后台还有 1 个生成任务在运行'), taskLine)
  check('other chapter still shows its own cards', (await page.locator('.p2c-paper-card').count()) === 1)

  await page.selectOption('.p2c-chapter-select', '1')
  await page.waitForSelector('.p2c-gen-running')
  check('returning to the chapter restores the running panel', true)
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await page.waitForSelector('.p2c-gen-cancelled', { timeout: 5_000 })
  check('cancel settles as cancelled and keeps old cards', await page.locator('.p2c-card-front').first().innerText() === oldFront && await page.locator('.p2c-rich-card').count() === 0)
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await page.waitForSelector('.p2c-gen-callout')

  // ---- generation: background success while reading another chapter ------
  await page.getByRole('button', { name: '生成精读卡' }).click()
  await page.getByRole('button', { name: '开始生成' }).click()
  await page.waitForSelector('.p2c-gen-running')
  await page.selectOption('.p2c-chapter-select', '0')
  await page.waitForSelector('.p2c-reader-taskline')
  // Wait for the background job to finish while the reader stays on chapter 1.
  await page.waitForFunction(() => (
    document.querySelector('.p2c-reader-toolbar .p2c-task-badge') === null
  ), { timeout: 8_000 })
  check('background job finishes without the chapter being open', await page.locator('.p2c-reader-taskline').count() === 0)

  await page.locator('.p2c-reader-toolbar .p2c-task-trigger').click()
  await page.waitForSelector('.p2c-task-row.is-success', { timeout: 4_000 })
  const successTask = (await page.locator('.p2c-task-row.is-success').innerText()).replace(/\s+/g, ' ')
  check('finished task waits in the task drawer', successTask.includes('第 2 章') && successTask.includes('已完成') && successTask.includes('6 张卡'), successTask)
  check('finished task reports the model route', successTask.includes('deepseek / deepseek-chat'), successTask)
  await page.getByRole('button', { name: '打开这一章' }).first().click()
  await page.waitForSelector('.p2c-rich-card', { timeout: 4_000 })
  check('task drawer opens the generated chapter', await page.locator('.p2c-chapter-select').inputValue() === '1')
  check('success replaces the deck with rich cards', await page.locator('.p2c-rich-card').count() === 1)
  check('success keeps cardIndex at first card', (await page.locator('.p2c-card-counter').innerText()).replace(/\s+/g, ' ') === '1 / 6')
  check('generated cards are model origin', await page.locator('.p2c-origin-badge').innerText() === '模型')
  check('generated question comes from the rich deck', await page.locator('.p2c-rich-question').innerText() === generatedCard.front)
  const successText = (await page.locator('.p2c-gen-success').innerText()).replace(/\s+/g, ' ')
  check(
    'success line reports provider/model/elapsed/repaired/warnings',
    successText.includes('deepseek / deepseek-chat') && successText.includes('修复 1 轮') && successText.includes('1 张卡片的标签已修正'),
    successText,
  )
  check('reader cardCount updated in place', (await page.locator('.p2c-reader-subtitle').innerText()).includes('17 张卡'))
  check('chapter meta shows six generated cards', (await page.locator('.p2c-cards-meta').innerText()).replace(/\s+/g, ' ').includes('6 张卡片'))

  await page.locator('.p2c-gen-success').getByRole('button', { name: '关闭', exact: true }).click()
  await page.waitForSelector('.p2c-chapter-badge.is-llm')
  check('dismissing success leaves the model-intensive badge', await page.locator('.p2c-chapter-badge.is-llm').innerText() === '模型精读')

  await page.locator('.p2c-reader-toolbar').getByRole('button', { name: '返回书架' }).click()
  await page.waitForSelector('.p2c-book')
  check('shelf cardCount updated without refetch', (await page.locator('.p2c-book-meta').first().innerText()).includes('17 张卡'))
  check('shelf exposes the generation task drawer', await page.locator('.p2c-shelf-task').count() === 1)
  await page.locator('.p2c-shelf-task').click()
  await page.waitForSelector('.p2c-task-row.is-success')
  check('shelf task drawer keeps the finished job', (await page.locator('.p2c-task-row.is-success').innerText()).includes('已完成'))
  await page.getByRole('button', { name: '关闭生成任务' }).click()
  await page.locator('.p2c-book-open').first().click()
  await page.waitForSelector('.p2c-paper-card')
  check('reopened chapter shows 模型精读 badge', await page.locator('.p2c-chapter-badge.is-llm').innerText() === '模型精读')
  check('model deck offers 重新生成', await page.getByRole('button', { name: '重新生成' }).count() === 1)

  // ---- regenerate must not overwrite notes -------------------------------
  await openNotes()
  await page.locator('.p2c-note-input').fill('生成后的笔记')
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '重新生成' }).click()
  await page.waitForSelector('.p2c-gen-confirm')
  await page.getByRole('button', { name: '开始生成' }).click()
  await page.waitForSelector('.p2c-gen-success', { timeout: 6_000 })
  await openNotes()
  check('regeneration keeps the existing note', await page.locator('.p2c-note-input').inputValue() === '生成后的笔记')
  check(
    'regeneration keeps the note in storage',
    (await readNotes())?.notes?.[`${bookId}:1:${generatedCard.id}`] === '生成后的笔记',
  )

  // ---- generation: error keeps old cards ---------------------------------
  await page.selectOption('.preview-select', 'generate-error')
  await page.waitForSelector('.p2c-gen-callout')
  const errorOldFront = await page.locator('.p2c-card-front').first().innerText()
  await page.getByRole('button', { name: '生成精读卡' }).click()
  await page.getByRole('button', { name: '开始生成' }).click()
  await page.waitForSelector('.p2c-gen-error', { timeout: 5_000 })
  const errorText = (await page.locator('.p2c-gen-error').innerText()).replace(/\s+/g, ' ')
  check('error shows the API message', errorText.includes('模型暂时不可用（预览模拟错误）'), errorText)
  check('error keeps the old cards', await page.locator('.p2c-card-front').first().innerText() === errorOldFront)
  check('error offers retry', await page.getByRole('button', { name: '重试' }).count() === 1)
  await page.getByRole('button', { name: '重试' }).click()
  await page.waitForSelector('.p2c-gen-running')
  await page.waitForSelector('.p2c-gen-error', { timeout: 5_000 })
  check('retry runs again and keeps old cards', await page.locator('.p2c-card-front').first().innerText() === errorOldFront)

  // ---- generic 360px compact ---------------------------------------------
  await page.setViewportSize({ width: 360, height: 800 })
  await page.selectOption('.preview-select', 'cards')
  await page.waitForSelector('.p2c-paper-card')
  const overflow = await page.evaluate(() => {
    const root = document.querySelector('.p2c-root')
    return {
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      root: root === null ? null : root.scrollWidth - root.clientWidth,
    }
  })
  check('no horizontal overflow at 360px', overflow.document <= overflow.viewport + 1 && (overflow.root ?? 0) <= 1, JSON.stringify(overflow))
  check('card deck fits at 360px', await page.locator('.p2c-paper-card').isVisible())

  check('no page errors', errors.length === 0, errors.join('; '))
  console.log(`\n[pdf2card] verify passed: ${passed} checks`)
} finally {
  await browser.close()
  server.close()
}
