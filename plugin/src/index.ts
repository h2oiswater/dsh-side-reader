/**
 * Host half of dsh side reader, loaded by Cordis as `lib/index.js`.
 *
 * It owns the PDF store, the authenticated `/api/pdf2card/*` Fetch routes, and
 * the on-demand rich-card generator. The browser half (cards/original reader)
 * lives in `src/client/`.
 *
 * Deliberately no `@deepseek-ai/*` imports: the plugin package does not depend
 * on the DSH runtime, so the context surface it uses is declared structurally.
 */

import { createCardGenerator, type GeneratorDeps } from './server/generate.ts'
import { createCardEvaluator } from './server/evaluate.ts'
import { NotesStore } from './server/notes.ts'
import { createFetchRoutes, type FetchRoute, type Logger } from './server/routes.ts'
import { StatsStore } from './server/stats.ts'
import { Pdf2CardStore, resolveDataRoot } from './server/store.ts'
import { version as pluginVersion } from '../package.json'

export const inject = ['connection']

/** Optional profile-row config: an explicit model route and card language. */
export interface PluginConfig {
  provider?: string
  model?: string
  outputLanguage?: 'zh' | 'book'
}

/** The part of `ctx` this plugin consumes. */
export interface PluginContext {
  logger?: Logger
  effect(callback: () => () => unknown, label: string): unknown
  /** Optional service lookup: `llm`, `agents`, and `agentDefaultModel` are read lazily. */
  get?(name: string): unknown
  connection: {
    fetch: {
      register(route: FetchRoute): () => Promise<void>
    }
  }
}

/** Read the raw config passed to `apply`, ignoring malformed values. */
function readConfig(input: unknown): PluginConfig {
  if (typeof input !== 'object' || input === null) return {}
  const record = input as Record<string, unknown>
  const provider = typeof record.provider === 'string' ? record.provider.trim() : ''
  const model = typeof record.model === 'string' ? record.model.trim() : ''
  const language = record.outputLanguage === 'book' ? 'book' : record.outputLanguage === 'zh' ? 'zh' : undefined
  return {
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    ...(language ? { outputLanguage: language } : {}),
  }
}

/** Mount the store, the exact routes, and the lazy model-backed generator. */
export function apply(ctx: PluginContext, rawConfig?: unknown): void {
  const root = resolveDataRoot()
  const store = new Pdf2CardStore(root)
  const notes = new NotesStore(root)
  const stats = new StatsStore(root)
  const config = readConfig(rawConfig)
  const getService: GeneratorDeps['getService'] = name => ctx.get?.(name)
  const logger = ctx.logger
  const generator = createCardGenerator({
    store,
    getService,
    ...(Object.keys(config).length > 0 ? { config } : {}),
    ...(logger === undefined ? {} : { logger }),
  })
  const evaluator = createCardEvaluator({
    store,
    notes,
    getService,
    ...(Object.keys(config).length > 0 ? { config } : {}),
    ...(logger === undefined ? {} : { logger }),
  })
  const routes = createFetchRoutes({
    store,
    notes,
    stats,
    getService,
    version: pluginVersion,
    ...(logger === undefined ? {} : { logger }),
    generate: (request, signal) => generator.generate(request, signal),
    evaluate: (request, signal) => evaluator.evaluate(request, signal),
  })
  for (const route of routes) {
    ctx.effect(
      () => ctx.connection.fetch.register(route),
      `pdf2card: ${route.path} Fetch route`,
    )
  }
  const routeLabel = routes.map(route => route.path).join(', ')
  ctx.logger?.info(`[pdf2card] ready: ${routes.length} routes under ${store.root} (${routeLabel})`)
}
