/**
 * Build the preview harness:
 *
 *   node preview/build.mjs
 *
 * esbuild comes from `plugin/node_modules` (as required: no new packages).
 * React is not a plugin dependency — the DSH checkout next door supplies it —
 * so we add that checkout's node_modules to esbuild's `nodePaths`. esbuild is
 * only used to produce a static preview.js; the plugin's real client bundle is
 * still built by the root build.mjs and keeps React external.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const pluginRoot = resolve(here, '..')

/** Where a React runtime could live; first match wins for `nodePaths`. */
const dshCheckouts = [
  process.env.DSH_CHECKOUT,
  process.env.DSH_REPO,
  resolve(pluginRoot, '../../deepseek-harness'),
].filter(root => typeof root === 'string')

/**
 * An installed profile hoists React to its private store, which is the case in
 * this workspace: the plugin's own node_modules has no React and the DSH
 * checkout next door may not either. `~/.dsh/profiles` is therefore a peer of
 * the checkout candidates rather than a fallback of it.
 */
const PROFILE_STORES = [
  resolve(homedir(), '.dsh/profiles/node_modules'),
  resolve(homedir(), '.dsh/profiles/web/node_modules'),
]

/** A pnpm checkout keeps React in the hidden hoisted store, not the top level. */
const reactRoots = [
  resolve(pluginRoot, 'node_modules'),
  ...(typeof process.env.PREVIEW_REACT_ROOT === 'string' && process.env.PREVIEW_REACT_ROOT !== ''
    ? [resolve(process.env.PREVIEW_REACT_ROOT)]
    : []),
  ...dshCheckouts.flatMap(root => [
    resolve(root, 'node_modules/.pnpm/node_modules'),
    resolve(root, 'node_modules'),
  ]),
  ...PROFILE_STORES,
]

/**
 * A pnpm store can hoist react and react-dom from different versions into one
 * directory (this workspace's profile does exactly that), which renders an empty
 * page. Accept a root only when both packages exist *and* their majors agree.
 */
function reactVersionOf(root) {
  const path = resolve(root, 'react/package.json')
  const domPath = resolve(root, 'react-dom/package.json')
  if (!existsSync(path) || !existsSync(domPath)) return null
  const read = (file) => JSON.parse(readFileSync(file, 'utf8')).version
  const react = read(path)
  const reactDom = read(domPath)
  return react.split('.')[0] === reactDom.split('.')[0] ? react : null
}

const nodePaths = reactRoots.filter(root => reactVersionOf(root) !== null)

/**
 * Last resort: sibling checkouts under the repo's parent directory often carry a
 * matching react/react-dom pair on developer machines. This is a bounded, single
 * `readdirSync` of the parent — no recursion, no network — and it only runs when
 * neither the plugin workspace nor an explicit checkout provides a usable pair.
 */
if (nodePaths.length === 0) {
  const parent = resolve(pluginRoot, '..', '..')
  try {
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const root = resolve(parent, entry.name, 'node_modules')
      if (reactVersionOf(root) !== null) nodePaths.push(root)
    }
  } catch {
    // An unreadable parent just means no fallback is available.
  }
}
const reactVersion = nodePaths.length === 0 ? null : reactVersionOf(nodePaths[0])

if (nodePaths.length === 0) {
  throw new Error(
    'preview/build.mjs: could not find React. Set DSH_CHECKOUT to the DeepSeek Harness '
    + 'checkout (the one whose node_modules contains react) or install react in the plugin workspace.',
  )
}

await build({
  absWorkingDir: pluginRoot,
  entryPoints: [resolve(here, 'preview.tsx')],
  outfile: resolve(here, 'preview.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  jsx: 'automatic',
  nodePaths,
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
})

console.log(`[pdf2card] preview built -> preview/preview.js (React ${reactVersion} from ${nodePaths[0]})`)
