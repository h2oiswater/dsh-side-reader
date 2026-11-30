/**
 * Screenshot the preview states at 430x900 with the locally installed Chrome.
 *
 *   node preview/screenshot.mjs
 *
 * playwright-core is not a plugin dependency; `browser.mjs` resolves it and the
 * local Chrome, and either can be overridden with PLAYWRIGHT_CORE / CHROME_PATH.
 */
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchBrowser } from './browser.mjs'
import { startPreviewServer } from './server.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const server = await startPreviewServer()

const browser = await launchBrowser()
const page = await browser.newPage({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2 })
page.on('console', (message) => {
  if (message.type() === 'error') console.error('[preview console]', message.text())
})
page.on('pageerror', error => console.error('[preview pageerror]', error))

await mkdir(resolve(here, 'screenshots'), { recursive: true })
await page.goto(`${server.origin}/index.html`, { waitUntil: 'networkidle' })

async function capture(file, waitSelector) {
  await page.waitForSelector(waitSelector)
  await page.waitForTimeout(450)
  await page.screenshot({ path: resolve(here, 'screenshots', file) })
  console.log(`[pdf2card] captured preview/screenshots/${file}`)
}

/** Put one element at the top of the reader's own scroll area. */
async function scrollTo(selector) {
  await page.evaluate((target) => {
    const scroller = document.querySelector('.p2c-reader-scroll')
    const element = document.querySelector(target)
    if (scroller === null || element === null) return
    const top = element.getBoundingClientRect().top
      - scroller.getBoundingClientRect().top
      + scroller.scrollTop
    scroller.scrollTo({ top: Math.max(0, top - 8) })
  }, selector)
  await page.waitForTimeout(350)
}

const shots = [
  { scenario: 'shelf', file: 'shelf.png', wait: '.p2c-book' },
  { scenario: 'cards', file: 'card-mode.png', wait: '.p2c-paper-card' },
  { scenario: 'original', file: 'original-mode.png', wait: '.p2c-page-marker' },
  { scenario: 'empty', file: 'empty.png', wait: '.p2c-dropzone' },
  { scenario: 'loading', file: 'loading.png', wait: '.p2c-skeleton-row' },
  { scenario: 'error', file: 'error.png', wait: '.p2c-error-panel' },
]

for (const shot of shots) {
  await page.selectOption('.preview-select', shot.scenario)
  await capture(shot.file, shot.wait)
}

// ---- study statistics ----------------------------------------------------
await page.selectOption('.preview-select', 'shelf')
await capture('stats.png', '.p2c-stats-tile')

await page.locator('.p2c-stats-toggle').click()
await page.waitForSelector('.p2c-stats.is-collapsed')
await page.waitForTimeout(250)
await page.screenshot({ path: resolve(here, 'screenshots', 'stats-collapsed.png') })
console.log('[pdf2card] captured preview/screenshots/stats-collapsed.png')
await page.locator('.p2c-stats-toggle').click()
await page.waitForSelector('.p2c-stats.is-collapsed', { state: 'detached' })

await page.setViewportSize({ width: 360, height: 800 })
await page.selectOption('.preview-select', 'shelf')
await page.waitForSelector('.p2c-stats-tile')
await page.waitForTimeout(350)
await page.screenshot({ path: resolve(here, 'screenshots', 'narrow-stats.png') })
console.log('[pdf2card] captured preview/screenshots/narrow-stats.png')
await page.setViewportSize({ width: 430, height: 900 })

// ---- rich card -----------------------------------------------------------
await page.selectOption('.preview-select', 'rich')
await capture('rich-card.png', '.p2c-rich-card')

await page.selectOption('.preview-select', 'rich')
await page.waitForSelector('.p2c-rich-card')
await scrollTo('.p2c-code-official')
await page.screenshot({ path: resolve(here, 'screenshots', 'rich-code.png') })
console.log('[pdf2card] captured preview/screenshots/rich-code.png')

// ---- generation: confirm / progress / success ----------------------------
await page.selectOption('.preview-select', 'auto')
await page.waitForSelector('.p2c-gen-callout')
await page.getByRole('button', { name: '生成精读卡' }).click()
await capture('generate-confirm.png', '.p2c-gen-confirm')

await page.getByRole('button', { name: '开始生成' }).click()
await page.waitForSelector('.p2c-gen-running')
await page.waitForTimeout(1_150)
await page.screenshot({ path: resolve(here, 'screenshots', 'generate-progress.png') })
console.log('[pdf2card] captured preview/screenshots/generate-progress.png')

await page.locator('.p2c-reader-toolbar .p2c-task-trigger').click()
await page.waitForSelector('.p2c-task-panel')
await page.waitForTimeout(350)
await page.screenshot({ path: resolve(here, 'screenshots', 'generation-tasks.png') })
console.log('[pdf2card] captured preview/screenshots/generation-tasks.png')
await page.getByRole('button', { name: '关闭生成任务' }).click()

await page.waitForSelector('.p2c-gen-success', { timeout: 8_000 })
await page.waitForTimeout(500)
await page.screenshot({ path: resolve(here, 'screenshots', 'generated.png') })
console.log('[pdf2card] captured preview/screenshots/generated.png')

// ---- notes ---------------------------------------------------------------
await page.selectOption('.preview-select', 'rich')
await page.waitForSelector('.p2c-rich-card')
// The recall section is `open` by default; only click when it is closed, so this
// step cannot toggle the textarea out of existence.
const recallOpen = await page.locator('.p2c-rich-details').nth(1)
  .evaluate(node => node.open)
if (!recallOpen) await page.locator('.p2c-rich-details').nth(1).locator('summary').click()
await page.locator('.p2c-note-input').fill('仪表断开时记待测，恢复后把实测值写进对应的观测时段。')
await page.locator('.p2c-rich-details').nth(1).scrollIntoViewIfNeeded()
await page.waitForTimeout(400)
await page.screenshot({ path: resolve(here, 'screenshots', 'notes.png') })
console.log('[pdf2card] captured preview/screenshots/notes.png')

await page.setViewportSize({ width: 1120, height: 900 })
await page.selectOption('.preview-select', 'shelf')
await page.waitForSelector('.p2c-book')
await page.waitForTimeout(350)
await page.screenshot({ path: resolve(here, 'screenshots', 'wide.png') })
console.log('[pdf2card] captured preview/screenshots/wide.png')

// Compact-pane verification: 360px is the narrowest sidebar the reader must fit.
await page.setViewportSize({ width: 360, height: 800 })
await page.selectOption('.preview-select', 'shelf')
await page.waitForSelector('.p2c-book')
await page.waitForTimeout(300)
await page.screenshot({ path: resolve(here, 'screenshots', 'narrow-shelf.png') })
await page.selectOption('.preview-select', 'cards')
await page.waitForSelector('.p2c-paper-card')
await page.waitForTimeout(400)
await page.screenshot({ path: resolve(here, 'screenshots', 'narrow-card.png') })
await page.selectOption('.preview-select', 'original')
await page.waitForSelector('.p2c-page-marker')
await page.waitForTimeout(400)
await page.screenshot({ path: resolve(here, 'screenshots', 'narrow-original.png') })

// The rich deck must also fit at 360px with code scrolling inside its pane.
await page.selectOption('.preview-select', 'rich')
await page.waitForSelector('.p2c-rich-card')
await page.waitForTimeout(400)
await page.screenshot({ path: resolve(here, 'screenshots', 'narrow-rich.png') })

const overflow = await page.evaluate(() => {
  const root = document.querySelector('.p2c-root')
  return {
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    root: root === null ? null : root.scrollWidth - root.clientWidth,
  }
})
console.log('[pdf2card] 360px overflow check', overflow)
if (overflow.document > overflow.viewport + 1 || (overflow.root ?? 0) > 1) {
  throw new Error(`preview has horizontal overflow at 360px: ${JSON.stringify(overflow)}`)
}

// ---- dark mode (token values mirror the DSH dark aliases) ----------------
await page.setViewportSize({ width: 430, height: 900 })
await page.evaluate(() => {
  document.body.setAttribute('data-ds-dark-theme', '')
  const tokens = {
    '--dsw-alias-bg-base': '#101418',
    '--dsw-alias-bg-layer-1': '#1b1f24',
    '--dsw-alias-bg-layer-2': '#22272e',
    '--dsw-alias-bg-layer-3': '#2d333b',
    '--dsw-alias-label-primary': '#e6edf3',
    '--dsw-alias-label-secondary': '#b1bac4',
    '--dsw-alias-label-tertiary': '#8b949e',
    '--dsw-alias-border-l1': 'rgba(240, 246, 252, 0.12)',
    '--dsw-alias-border-l2': 'rgba(240, 246, 252, 0.20)',
    '--dsw-alias-interactive-bg-hover': 'rgba(240, 246, 252, 0.08)',
    '--dsw-alias-state-error-primary': '#f85149',
    '--dsw-focus-ring-color': '#91c8aa',
  }
  for (const [name, value] of Object.entries(tokens)) {
    document.documentElement.style.setProperty(name, value)
  }
})
await page.selectOption('.preview-select', 'shelf')
await page.waitForSelector('.p2c-book')
await page.waitForTimeout(350)
await page.screenshot({ path: resolve(here, 'screenshots', 'dark-shelf.png') })
console.log('[pdf2card] captured preview/screenshots/dark-shelf.png')
await page.waitForSelector('.p2c-stats-tile')
await page.waitForTimeout(350)
await page.screenshot({ path: resolve(here, 'screenshots', 'dark-stats.png') })
console.log('[pdf2card] captured preview/screenshots/dark-stats.png')
await page.selectOption('.preview-select', 'rich')
await page.waitForSelector('.p2c-rich-card')
await page.waitForTimeout(400)
await page.screenshot({ path: resolve(here, 'screenshots', 'dark-card.png') })
console.log('[pdf2card] captured preview/screenshots/dark-card.png')

await page.selectOption('.preview-select', 'original')
await page.waitForSelector('.p2c-page-marker')
await page.waitForTimeout(450)
await page.screenshot({ path: resolve(here, 'screenshots', 'dark-original.png') })
console.log('[pdf2card] captured preview/screenshots/dark-original.png')

await browser.close()
server.close()
