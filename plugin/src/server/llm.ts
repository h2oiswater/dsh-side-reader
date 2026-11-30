/**
 * Structural host-side LLM plumbing for the rich-card generator.
 *
 * The plugin deliberately has no `@deepseek-ai/*` runtime dependency, so every
 * service shape used here is declared structurally. Callers pass a
 * `getService(name)` accessor; we read `llm`, `agents`, and `agentDefaultModel`
 * through it, resolve one exact provider/model route, and stream one
 * completion. Provider failures arrive as a terminal `finish` chunk, never as
 * a thrown error, so the stream is consumed here and mapped onto
 * {@link GenerateError}.
 */

import { messageOf, Pdf2CardError } from './errors.ts'

/** The host's service locator, e.g. `ctx.get`. */
export type GetService = (name: string) => unknown

/** A provider/model pair that can be sent to `LlmRuntime.stream`. */
export interface LlmRoute {
  provider: string
  model: string
}

/** Detached provider metadata; only `id` is consumed. */
export interface LlmProviderInfo {
  id: string
  name: string
}

/** Detached model metadata; only `id`/`name` are consumed. */
export interface LlmModelInfo {
  id: string
  name: string
}

/** Optional route metadata used for output caps and reasoning effort. */
export interface LlmResolvedModelInfo extends LlmModelInfo {
  context?: { contextWindow: number }
  defaultMaxTokens?: number
  reasoning?: {
    efforts: ReadonlyArray<{ id: string; name?: string; description?: string }>
    defaultEffort?: string
  }
}

/** Serialized provider or transport failure carried by a finish reason. */
export interface LlmFailure {
  code: string
  message: string
  status?: number
  providerRetryAfterMs?: number
}

/** Terminal reason attached to the last stream chunk. */
export type LlmFinishReason =
  | { kind: 'stop' }
  | { kind: 'tool-calls' }
  | { kind: 'max-tokens' }
  | { kind: 'error'; failure: LlmFailure }
  | { kind: 'aborted'; failure: LlmFailure }

/** Token accounting from one usage chunk. */
export interface LlmTokenUsage {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
}

/**
 * One streaming chunk. Only `text-delta`, `usage`, and `finish` are read; the
 * remaining chunk kinds (block boundaries, reasoning deltas, …) are ignored.
 */
export interface LlmStreamChunk {
  type: string
  text?: string
  usage?: LlmTokenUsage
  reason?: LlmFinishReason
}

/** One user message with one text block; the only shape this plugin sends. */
export interface LlmGenerateOptions {
  provider: string
  model: string
  system?: string
  messages: Array<{ role: 'user'; content: Array<{ type: 'text'; text: string }> }>
  maxTokens?: number
  temperature?: number
  reasoningEffort?: string
  /**
   * Stable conversation identity handed to the adapter's transport layer.
   *
   * Adapters may map it to model-hidden request metadata. OpenCode-family
   * providers require it — they answer 400 `MissingSessionID` without the
   * `x-opencode-session` header — while other adapters simply ignore it.
   */
  sessionId?: string
  purpose?: string
  signal?: AbortSignal
}

/** The subset of the `llm` service this plugin needs. */
export interface LlmRuntime {
  listProviders(): LlmProviderInfo[]
  listModels(provider: string): Promise<LlmModelInfo[]>
  resolveModelInfo?(provider: string, model: string, signal?: AbortSignal): Promise<LlmResolvedModelInfo>
  stream(options: LlmGenerateOptions): AsyncIterable<LlmStreamChunk>
}

/**
 * A failure that owns its HTTP status and machine-readable API code. Extends
 * `Pdf2CardError` so the existing route wrapper serializes it unchanged.
 */
export class GenerateError extends Pdf2CardError {
  constructor(status: number, code: string, message: string) {
    super(status, code, message)
    this.name = 'GenerateError'
  }
}

/** Cancellation requested by the caller (client aborted or navigated away). */
export function cancelledError(): GenerateError {
  return new GenerateError(409, 'cancelled', 'Generation was cancelled.')
}

/** The generation deadline expired. */
export function timeoutError(): GenerateError {
  return new GenerateError(504, 'timeout', 'The model call timed out. Please try again.')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

function clip(value: string, limit: number): string {
  const trimmed = value.trim()
  return trimmed.length <= limit ? trimmed : `${trimmed.slice(0, limit - 1)}…`
}

/** Read a complete provider/model selection; partial selections are ignored. */
export function readModelSelection(value: unknown): LlmRoute | null {
  if (!isRecord(value)) return null
  const provider = nonEmptyString(value.provider)
  const model = nonEmptyString(value.model)
  return provider && model ? { provider, model } : null
}

/** Call a method found on an unknown structural service without trusting it. */
function callMethod(target: unknown, key: string, ...args: unknown[]): unknown {
  if (!isRecord(target)) return undefined
  const method = target[key]
  if (typeof method !== 'function') return undefined
  return (method as (...parameters: unknown[]) => unknown).apply(target, args)
}

/** A stable routing identity: the caller's Session id, or a scoped fallback. */
export function routingSessionId(sessionId: string | undefined, fallback: string): string {
  return sessionId !== undefined && sessionId.length > 0 ? sessionId : fallback
}

/** Structurally detect an `llm` service; `null` when the host has none. */
export function readLlmRuntime(service: unknown): LlmRuntime | null {
  if (!isRecord(service)) return null
  if (typeof service.listProviders !== 'function') return null
  if (typeof service.listModels !== 'function') return null
  if (typeof service.stream !== 'function') return null
  return service as unknown as LlmRuntime
}

/** Read a service without letting a disposed locator break route resolution. */
function readService(getService: GetService, name: string): unknown {
  try {
    return getService(name)
  } catch {
    return undefined
  }
}

/** The route the chatting Session is using, when the host exposes it. */
function sessionModelRoute(getService: GetService, sessionId: string | undefined): LlmRoute | null {
  if (!sessionId) return null
  try {
    const agent = callMethod(readService(getService, 'agents'), 'get', sessionId)
    if (!isRecord(agent)) return null
    return readModelSelection(callMethod(agent.model, 'current'))
  } catch {
    return null
  }
}

/** The host-wide default model selection. */
function defaultModelRoute(getService: GetService): LlmRoute | null {
  try {
    return readModelSelection(callMethod(readService(getService, 'agentDefaultModel'), 'currentSelection'))
  } catch {
    return null
  }
}

/** Inputs to route resolution; request fields win over plugin config, etc. */
export interface RouteResolutionInput {
  getService: GetService
  request: { provider?: string; model?: string; sessionId?: string }
  config?: { provider?: string; model?: string }
  signal?: AbortSignal
}

/** Which precedence step named the selected route. */
export type LlmRouteSource = 'request' | 'config' | 'session' | 'default'

/** A ready route plus the metadata captured while probing it. */
export interface ReadyLlmRoute {
  llm: LlmRuntime
  route: LlmRoute
  source: LlmRouteSource
  info?: LlmResolvedModelInfo
}

function abortIfRequested(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw cancelledError()
}

/**
 * Resolve and probe one exact route.
 *
 * Order: explicit request → plugin config → Session model → host default.
 * A source only participates when it names both provider and model; partial
 * overrides are ignored rather than mixed into another source's route.
 */
export async function resolveLlmRoute(input: RouteResolutionInput): Promise<ReadyLlmRoute> {
  const { getService, request, config, signal } = input
  abortIfRequested(signal)

  const llm = readLlmRuntime(readService(getService, 'llm'))
  if (!llm) {
    throw new GenerateError(503, 'llm-unavailable', 'No LLM service is available in this host.')
  }

  const explicit = readModelSelection(request)
  const configured = explicit ? null : readModelSelection(config)
  const session = explicit || configured ? null : sessionModelRoute(getService, request.sessionId)
  const fallback = explicit || configured || session ? null : defaultModelRoute(getService)
  const selected = explicit ?? configured ?? session ?? fallback
  if (!selected) {
    throw new GenerateError(
      503,
      'not-ready',
      'No model is selected. Choose a provider and model in the Session or plugin settings, then retry.',
    )
  }
  const source: LlmRouteSource = explicit ? 'request' : configured ? 'config' : session ? 'session' : 'default'

  return probeLlmRoute(llm, selected, signal, source)
}

async function probeLlmRoute(
  llm: LlmRuntime,
  route: LlmRoute,
  signal: AbortSignal | undefined,
  source: LlmRouteSource,
): Promise<ReadyLlmRoute> {
  abortIfRequested(signal)

  let providers: LlmProviderInfo[]
  try {
    providers = llm.listProviders()
  } catch (error) {
    throw new GenerateError(503, 'llm-unavailable', `The LLM service cannot list providers: ${messageOf(error)}`)
  }
  if (!Array.isArray(providers) || !providers.some(entry => entry.id === route.provider)) {
    throw new GenerateError(
      503,
      'model-unavailable',
      `Model provider "${route.provider}" is not registered in this host.`,
    )
  }

  let models: LlmModelInfo[]
  try {
    models = await llm.listModels(route.provider)
  } catch (error) {
    abortIfRequested(signal)
    throw generateErrorFromUnknown(error, route)
  }
  abortIfRequested(signal)
  // An empty catalog is the adapter's usual signal that no credential is set.
  if (!Array.isArray(models) || models.length === 0) {
    throw new GenerateError(
      503,
      'not-ready',
      `Provider "${route.provider}" advertises no models. Check that its credentials are configured.`,
    )
  }

  let info: LlmResolvedModelInfo | undefined
  if (typeof llm.resolveModelInfo === 'function') {
    try {
      info = await llm.resolveModelInfo(route.provider, route.model, signal)
    } catch (error) {
      abortIfRequested(signal)
      if (error instanceof GenerateError) throw error
      throw generateErrorFromUnknown(
        error,
        route,
        `Model "${route.model}" is not available on provider "${route.provider}".`,
      )
    }
  } else if (!models.some(entry => entry.id === route.model)) {
    throw new GenerateError(
      503,
      'model-unavailable',
      `Model "${route.model}" is not offered by provider "${route.provider}".`,
    )
  }
  abortIfRequested(signal)

  return { llm, route, source, ...(info ? { info } : {}) }
}

/**
 * Pick a low-cost reasoning effort for a one-shot JSON generation: the first
 * advertised non-high effort (`off`/`none` when present). Returns `undefined`
 * when the route advertises no effort or only high efforts, which preserves the
 * adapter's own default.
 */
export function reasoningEffortFor(info: LlmResolvedModelInfo | undefined): string | undefined {
  const efforts = info?.reasoning?.efforts
  if (!Array.isArray(efforts) || efforts.length === 0) return undefined
  const ids = efforts.map(effort => effort.id).filter(id => typeof id === 'string' && id.length > 0)
  const off = ids.find(id => /^(?:off|none|disabled?|minimal)$/i.test(id))
  if (off) return off
  return ids.find(id => !/high|xhigh|max/i.test(id))
}

function readFailure(value: unknown): LlmFailure | null {
  if (!isRecord(value) || typeof value.code !== 'string') return null
  return {
    code: value.code,
    message: typeof value.message === 'string' ? value.message : '',
    ...(typeof value.status === 'number' ? { status: value.status } : {}),
    ...(typeof value.providerRetryAfterMs === 'number'
      ? { providerRetryAfterMs: value.providerRetryAfterMs }
      : {}),
  }
}

function failureFromUnknown(error: unknown): LlmFailure | null {
  if (!isRecord(error)) return null
  const nested = readFailure(error.failure)
  if (nested) return nested
  if (typeof error.code === 'string') {
    return { code: error.code, message: typeof error.message === 'string' ? error.message : messageOf(error) }
  }
  return null
}

/** Structurally read a finish reason; malformed reasons are treated as absent. */
function readFinishReason(value: unknown): LlmFinishReason | null {
  if (!isRecord(value) || typeof value.kind !== 'string') return null
  if (value.kind === 'stop' || value.kind === 'tool-calls' || value.kind === 'max-tokens') {
    return { kind: value.kind }
  }
  if (value.kind === 'error' || value.kind === 'aborted') {
    const failure = readFailure(value.failure)
    return failure ? { kind: value.kind, failure } : null
  }
  return null
}

/** Map provider-neutral failure codes onto this plugin's HTTP error codes. */
export function generateErrorForFailure(failure: LlmFailure | undefined, route: LlmRoute): GenerateError {
  const code = typeof failure?.code === 'string' ? failure.code.trim().toUpperCase() : ''
  const detail = typeof failure?.message === 'string' ? clip(failure.message, 240) : ''
  const suffix = detail.length > 0 ? ` ${detail}` : ''
  switch (code) {
    case 'MISSING_CREDENTIAL':
    case 'AUTH':
      return new GenerateError(
        503,
        'not-ready',
        `Provider "${route.provider}" is not ready: its credentials are missing or rejected.${suffix}`,
      )
    case 'NO_ADAPTER':
      return new GenerateError(503, 'model-unavailable', `Provider "${route.provider}" has no adapter mounted.${suffix}`)
    case 'QUOTA':
    case 'RATE_LIMIT':
      return new GenerateError(429, 'rate-limited', `Provider "${route.provider}" is rate limited or out of quota.${suffix}`)
    case 'TIMEOUT':
      return new GenerateError(504, 'timeout', `Provider "${route.provider}" timed out.${suffix}`)
    case 'CONTEXT_WINDOW_EXCEEDED':
      return new GenerateError(413, 'input-too-large', 'The chapter prompt does not fit the model context window.')
    case 'ABORTED':
    case 'CANCELLED':
      return cancelledError()
    default:
      return new GenerateError(502, 'llm-failed', `The model call failed (${code || 'UNKNOWN'}).${suffix}`)
  }
}

/** Convert any thrown value from a probe/stream into a typed generator error. */
export function generateErrorFromUnknown(
  error: unknown,
  route: LlmRoute,
  fallbackMessage?: string,
): GenerateError {
  if (error instanceof GenerateError) return error
  const failure = failureFromUnknown(error)
  if (failure) return generateErrorForFailure(failure, route)
  if (error instanceof Error && error.name === 'AbortError') return cancelledError()
  return new GenerateError(502, 'llm-failed', fallbackMessage ?? `The model call failed: ${messageOf(error)}`)
}

/** Text and accounting accumulated from one streamed completion. */
export interface LlmCompletion {
  text: string
  usage?: LlmTokenUsage
  finishKind?: string
}

function mergeUsage(current: LlmTokenUsage | undefined, next: LlmTokenUsage | undefined): LlmTokenUsage | undefined {
  if (!next) return current
  if (!current) return next
  return {
    inputTokens: (current.inputTokens ?? 0) + (next.inputTokens ?? 0),
    outputTokens: (current.outputTokens ?? 0) + (next.outputTokens ?? 0),
    totalTokens: (current.totalTokens ?? (current.inputTokens ?? 0) + (current.outputTokens ?? 0))
      + (next.totalTokens ?? (next.inputTokens ?? 0) + (next.outputTokens ?? 0)),
  }
}

function checkStreamAbort(requestSignal: AbortSignal, timeoutSignal: AbortSignal): void {
  if (requestSignal.aborted) throw cancelledError()
  if (timeoutSignal.aborted) throw timeoutError()
}

/**
 * Consume one completion: join text deltas, keep usage, and require a terminal
 * `finish` reason. Stream-ended failure chunks are mapped through
 * {@link generateErrorForFailure}; a stream that ends without a finish reason is
 * treated as a transport failure rather than silently accepted.
 */
export async function consumeLlmStream(
  stream: AsyncIterable<LlmStreamChunk>,
  controls: { requestSignal: AbortSignal; timeoutSignal: AbortSignal; route: LlmRoute },
): Promise<LlmCompletion> {
  const { requestSignal, timeoutSignal, route } = controls
  let text = ''
  let usage: LlmTokenUsage | undefined
  let reason: LlmFinishReason | undefined

  try {
    for await (const chunk of stream) {
      checkStreamAbort(requestSignal, timeoutSignal)
      if (!isRecord(chunk)) continue
      if (chunk.type === 'text-delta') {
        if (typeof chunk.text === 'string') text += chunk.text
      } else if (chunk.type === 'usage') {
        usage = mergeUsage(usage, chunk.usage)
      } else if (chunk.type === 'finish') {
        reason = readFinishReason(chunk.reason) ?? undefined
        break
      }
    }
  } catch (error) {
    checkStreamAbort(requestSignal, timeoutSignal)
    if (error instanceof GenerateError) throw error
    throw generateErrorFromUnknown(error, route, `The model stream failed: ${messageOf(error)}`)
  }

  checkStreamAbort(requestSignal, timeoutSignal)
  if (!reason) {
    throw new GenerateError(502, 'llm-failed', 'The model stream ended without a terminal finish reason.')
  }
  if (reason.kind === 'error' || reason.kind === 'aborted') {
    if (reason.kind === 'aborted' && requestSignal.aborted) throw cancelledError()
    if (reason.kind === 'aborted' && timeoutSignal.aborted) throw timeoutError()
    throw generateErrorForFailure(reason.failure, route)
  }

  return {
    text,
    ...(usage ? { usage } : {}),
    finishKind: reason.kind,
  }
}
