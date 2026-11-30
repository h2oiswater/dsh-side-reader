/**
 * Build the host and client bundles for dsh side reader:
 *
 * - `lib/index.js`  Node ESM host half, loaded by the Cordis Loader. npm
 *   dependencies (pdfjs-dist) stay external because the linked package has its
 *   own node_modules.
 * - `lib/client.js` the browser plugin artifact. The DSH module loader expects
 *   a lazy factory posted to `window.__ModuleLoader__`, not a plain ESM bundle.
 *   React and DSH platform packages stay external and resolve through the
 *   loader's `require`; everything else is inlined.
 *
 *   node build.mjs --watch   rebuild on change
 */
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { context, build } from 'esbuild'

const root = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const id = pkg.name
const watch = process.argv.includes('--watch')

/** External rows available to a browser plugin bundle. */
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
]

const host = {
  entryPoints: [resolve(root, 'src/index.ts')],
  outfile: resolve(root, 'lib/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  sourcemap: true,
  legalComments: 'none',
  logLevel: 'info',
}

const client = {
  entryPoints: [resolve(root, 'src/client/index.tsx')],
  outfile: resolve(root, 'lib/client.js'),
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  external: [...CLIENT_EXTERNALS, '@deepseek-ai/*'],
  sourcemap: true,
  legalComments: 'none',
  logLevel: 'info',
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.MODE': '"production"',
    'import.meta.env': '{"MODE":"production"}',
  },
  banner: {
    js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(id)}, factory: (require) => {`
      + 'var module = { exports: {} }; var exports = module.exports;',
  },
  footer: {
    js: 'return module.exports; } });',
  },
}

if (watch) {
  const hostCtx = await context(host)
  const clientCtx = await context(client)
  await Promise.all([hostCtx.watch(), clientCtx.watch()])
  console.log(`[pdf2card] watching ${id}`)
} else {
  await Promise.all([build(host), build(client)])
  console.log(`[pdf2card] built ${id} -> lib/index.js, lib/client.js`)
}
