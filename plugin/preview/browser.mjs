/**
 * Locate playwright-core and the local Chrome, then launch one browser.
 *
 * playwright-core is deliberately not a plugin dependency: it is a dev-time
 * harness, and this repo already relies on the machine's own Chrome. The module
 * therefore resolves it from, in order: `PLAYWRIGHT_CORE`, an installed
 * `playwright-core` next to this repo (a normal `npm i playwright-core`), the
 * DSH checkout, and the profile store. An explicit `PLAYWRIGHT_CORE` always wins.
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))

/** Where playwright-core could live when it is not resolvable by bare name. */
const PLAYWRIGHT_CANDIDATES = [
  join(process.cwd(), 'node_modules/playwright-core'),
  resolve(here, '../../../deepseek-harness/node_modules/.pnpm/node_modules/playwright-core'),
  join(homedir(), '.dsh/profiles/node_modules/playwright-core'),
]

/** Browsers the harness may drive; first existing wins. */
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
]

function resolvePlaywright() {
  const explicit = process.env.PLAYWRIGHT_CORE
  if (typeof explicit === 'string' && explicit !== '') return explicit
  for (const candidate of PLAYWRIGHT_CANDIDATES) {
    if (existsSync(join(candidate, 'package.json'))) return candidate
  }
  try {
    return require.resolve('playwright-core')
  } catch {
    // Fall through to the actionable error below.
  }
  throw new Error(
    'verify: could not find playwright-core. Install it in the plugin workspace '
    + '(`npm i -D playwright-core`) or set PLAYWRIGHT_CORE to its directory.',
  )
}

function resolveChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (typeof candidate === 'string' && candidate !== '' && existsSync(candidate)) return candidate
  }
  throw new Error('verify: could not find Chrome. Set CHROME_PATH to a browser binary.')
}

/** Launch one Chromium with the machine's Chrome; the caller closes it. */
export async function launchBrowser() {
  const { chromium } = require(resolvePlaywright())
  return chromium.launch({ executablePath: resolveChrome() })
}
