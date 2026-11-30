/**
 * Study statistics for one tab body: the 30-day board snapshot, the foreground
 * reading heartbeat, and the debounced submission of the recorder's deltas.
 *
 * Why this hook exists: the board must stay fresh while the reader is open without
 * polluting components with timers, visibility checks, and abort bookkeeping, and
 * a stats failure must never interrupt reading. Every timer here is owned by this
 * hook, the pending delta is kept across failed flushes (the recorder does that),
 * and the inline error always carries both a retry and a dismiss action.
 *
 * Clock policy: the browser only counts seconds while the page is visible, a book
 * is open, and the user interacted in the last three minutes. The recorder dedupes
 * cards per day in `localStorage`, so re-viewing an already counted card is a no-op
 * even after a reload.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { STATS_WINDOW_DAYS } from '../shared/stats.ts'
import type { StatsBookRef, StudyStats } from '../shared/types.ts'
import { isAbortError, Pdf2cardApiError, type Api } from './api.ts'
import { createStatsRecorder, type StatsRecorder } from './stats.ts'

/** Heartbeat period; one tick credits this many reading seconds. */
export const STUDY_STATS_TICK_MS = 15_000
/** No interaction for this long and the heartbeat stops counting. */
export const STUDY_STATS_IDLE_MS = 3 * 60_000
/** A pending delta is submitted after this long, at the latest. */
export const STUDY_STATS_FLUSH_MS = 500
/** Accumulated seconds that force a flush on the next heartbeat. */
export const STUDY_STATS_FLUSH_SECONDS = 60
/** The board refreshes this often while a book is open. */
export const STUDY_STATS_REFRESH_MS = 60_000

const TICK_SECONDS = STUDY_STATS_TICK_MS / 1000

const HOST_OUTDATED_CODE = 'host-outdated'
const READ_FAILURE_MESSAGE = '统计暂时读取失败，不影响阅读。'
const SAVE_FAILURE_MESSAGE = '阅读记录暂时没能保存，下次会自动重试。'

/** Where an inline message came from; a good read must not clear a save failure. */
type FailureSource = 'read' | 'submit'

interface InlineFailure {
  message: string
  source: FailureSource
}

export interface StudyStatsError {
  message: string
  /** Re-read the board and retry the pending delta. */
  retry: () => void
  /** Hide the row until the next failure; the pending delta is kept. */
  dismiss: () => void
}

export interface StudyStatsState {
  stats: StudyStats | null
  /** True until the first read settles. */
  loading: boolean
  /** True while an explicit refresh is in flight (drives the spinner). */
  refreshing: boolean
  error: StudyStatsError | null
  refresh: () => void
  /** Reader calls this whenever a card becomes visible in cards mode. */
  markCard: (chapterIndex: number, cardId: string) => void
}

export interface StudyStatsOptions {
  api: Api
  /** Book open in the reader; null on the shelf, where nothing is timed. */
  book: StatsBookRef | null
}

/**
 * A string key so a caller that rebuilds `{id, title}` on every render does not
 * look like a book change and restart the timers.
 */
function bookKeyOf(book: StatsBookRef | null): string | null {
  return book === null ? null : `${book.id}\u0000${book.title}`
}

/**
 * Host-outdated keeps the actionable message the data layer produced (it tells
 * the learner to restart DeepSeek Harness); other failures use the fallback
 * instead of a raw network error.
 */
function messageOf(failure: unknown, fallback: string): string {
  if (failure instanceof Pdf2cardApiError && failure.code === HOST_OUTDATED_CODE) {
    return failure.message
  }
  return fallback
}

export function useStudyStats({ api, book }: StudyStatsOptions): StudyStatsState {
  const [stats, setStats] = useState<StudyStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [failure, setFailure] = useState<InlineFailure | null>(null)

  const apiRef = useRef(api)
  apiRef.current = api
  const bookRef = useRef<StatsBookRef | null>(book)
  bookRef.current = book
  const recorderRef = useRef<StatsRecorder | null>(null)
  const statsRef = useRef<StudyStats | null>(null)
  const failureRef = useRef<InlineFailure | null>(null)
  const mounted = useRef(true)
  const readAbort = useRef<AbortController | null>(null)
  /** A border-case refresh waits for a foreground read instead of cancelling it. */
  const quietQueued = useRef(false)
  const flushTimer = useRef<number | null>(null)
  const lastInteractionAt = useRef(Date.now())
  const previousBookKey = useRef<string | null>(null)

  /**
   * Create the recorder on first use rather than in an effect: the Reader's
   * card-view effect runs before the parent's book-sync effect, and the very
   * first card of a visit must not be dropped.
   */
  function ensureRecorder(): StatsRecorder {
    if (recorderRef.current === null) {
      recorderRef.current = createStatsRecorder({
        submit: async (delta) => { await apiRef.current.addStats(delta) },
      })
    }
    return recorderRef.current
  }

  function showFailure(message: string, source: FailureSource): void {
    const next: InlineFailure = { message, source }
    failureRef.current = next
    if (mounted.current) setFailure(next)
  }

  function clearFailure(source: FailureSource): void {
    if (failureRef.current?.source !== source) return
    failureRef.current = null
    if (mounted.current) setFailure(null)
  }

  /** Read the 30-day board; a quiet refresh never hides a usable snapshot. */
  async function readStats(quiet: boolean): Promise<void> {
    // A foreground read owns the loading flag. A quiet refresh must not cancel
    // it (the early-return would leave the spinner up), so it queues instead and
    // runs once the foreground read settles.
    if (quiet && readAbort.current !== null) {
      quietQueued.current = true
      return
    }
    readAbort.current?.abort()
    const controller = new AbortController()
    readAbort.current = controller
    if (!quiet && mounted.current) {
      setLoading(true)
      setRefreshing(true)
    }
    try {
      const next = await apiRef.current.getStats(STATS_WINDOW_DAYS, controller.signal)
      if (controller.signal.aborted || !mounted.current) return
      statsRef.current = next
      setStats(next)
      clearFailure('read')
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error) || !mounted.current) return
      // The stale board stays on screen; a background read must not start nagging.
      if (quiet && statsRef.current !== null) return
      showFailure(messageOf(error, READ_FAILURE_MESSAGE), 'read')
    } finally {
      if (mounted.current && readAbort.current === controller) {
        readAbort.current = null
        setLoading(false)
        setRefreshing(false)
        if (quietQueued.current) {
          quietQueued.current = false
          void readStats(true)
        }
      }
    }
  }

  /**
   * Submit the recorder's pending delta. A failure keeps the increment pending
   * inside the recorder, so the next heartbeat retries it; success re-reads the
   * board so today's tiles catch up.
   */
  async function flushNow(options: { refresh?: boolean } = {}): Promise<void> {
    const recorder = recorderRef.current
    if (recorder === null) return
    try {
      await recorder.flush()
      if (!mounted.current) return
      clearFailure('submit')
      if (options.refresh !== false) await readStats(true)
    } catch (error) {
      if (isAbortError(error) || !mounted.current) return
      showFailure(messageOf(error, SAVE_FAILURE_MESSAGE), 'submit')
    }
  }

  function scheduleFlush(): void {
    if (flushTimer.current !== null) window.clearTimeout(flushTimer.current)
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null
      void flushNow()
    }, STUDY_STATS_FLUSH_MS)
  }

  /** Ticks and refreshes both run from the mount effect; its cleanup owns them. */
  function runOnce(): void {
    if (document.visibilityState !== 'visible') return
    const active = bookRef.current
    if (active === null) return
    if (Date.now() - lastInteractionAt.current >= STUDY_STATS_IDLE_MS) return
    const recorder = ensureRecorder()
    // Register again so a midnight rollover while reading still lands in a bucket.
    recorder.setActiveBook(active)
    recorder.addReadingSeconds(TICK_SECONDS)
    const pending = recorder.pending()
    if (pending !== null && (pending.seconds ?? 0) >= STUDY_STATS_FLUSH_SECONDS) scheduleFlush()
  }

  const refresh = useCallback((): void => { void readStats(false) }, [])

  /** Stable identity: the Reader's effect depends on it and re-runs on every render otherwise. */
  const markCard = useCallback((chapterIndex: number, cardId: string): void => {
    const active = bookRef.current
    if (active === null) return
    const recorder = ensureRecorder()
    recorder.setActiveBook(active)
    recorder.markCard(chapterIndex, cardId)
    scheduleFlush()
  }, [])

  const retry = useCallback((): void => {
    failureRef.current = null
    setFailure(null)
    // A pending delta and a failed read can coexist; retry both, harmlessly.
    // The explicit read below owns the board, so the flush skips its own refresh.
    void flushNow({ refresh: false })
    void readStats(false)
  }, [])

  const dismiss = useCallback((): void => {
    failureRef.current = null
    setFailure(null)
  }, [])

  // Sync the recorder's active book. Leaving or switching a book flushes first so
  // the last minutes of reading are not stranded in the unmounted reader.
  const bookKey = bookKeyOf(book)
  useEffect(() => {
    const recorder = ensureRecorder()
    recorder.setActiveBook(bookRef.current)
    if (bookRef.current !== null) lastInteractionAt.current = Date.now()
    if (previousBookKey.current !== null && previousBookKey.current !== bookKey) {
      void flushNow()
    }
    previousBookKey.current = bookKey
  }, [bookKey])

  useEffect(() => {
    mounted.current = true
    void readStats(false)

    const interactionEvents = ['pointerdown', 'keydown', 'wheel', 'scroll'] as const
    const onInteraction = (): void => { lastInteractionAt.current = Date.now() }
    const listen = (remove: boolean): void => {
      for (const name of interactionEvents) {
        const options: AddEventListenerOptions = { passive: true, capture: true }
        if (remove) window.removeEventListener(name, onInteraction, options)
        else window.addEventListener(name, onInteraction, options)
      }
    }
    listen(false)

    // The tab may be going away: submit without waiting for a board refresh.
    const onPageHide = (): void => { void flushNow({ refresh: false }) }
    window.addEventListener('pagehide', onPageHide)

    const tickTimer = window.setInterval(runOnce, STUDY_STATS_TICK_MS)
    const refreshTimer = window.setInterval(() => {
      if (bookRef.current === null) return
      void readStats(true)
    }, STUDY_STATS_REFRESH_MS)

    return () => {
      mounted.current = false
      listen(true)
      window.removeEventListener('pagehide', onPageHide)
      window.clearInterval(tickTimer)
      window.clearInterval(refreshTimer)
      if (flushTimer.current !== null) {
        window.clearTimeout(flushTimer.current)
        flushTimer.current = null
      }
      readAbort.current?.abort()
      readAbort.current = null
      // Fire-and-forget: `addStats` uses `keepalive`, so the last batch can still
      // land while the component is gone. State updates are skipped once unmounted.
      void flushNow({ refresh: false })
      recorderRef.current = null
    }
  }, [])

  const error: StudyStatsError | null = failure === null
    ? null
    : { message: failure.message, retry, dismiss }

  return { stats, loading, refreshing, error, refresh, markCard }
}
