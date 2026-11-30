/**
 * Background generation state for the whole tab body.
 *
 * Jobs belong to the host, not to a chapter or to the Reader component. This
 * hook owns the poll loop, the task list, dismissal state, and the one-time
 * book refetch after a job succeeds. Because it lives above the shelf/reader
 * switch, changing chapters, returning to the shelf, or reloading the page
 * cannot drop a running job.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookDetail, GenerateCardsRequest, GenerationJob } from '../shared/types.ts'
import { errorMessage, isAbortError, type Api } from './api.ts'

export interface GenerationJobsOptions {
  client: Api
  sessionId?: string
  /** Book currently open in the reader, if any. */
  bookId: string | null
  /** Full-book refresh after this book's job succeeds. */
  onBookUpdated: (book: BookDetail) => void
  /** Keep the shelf row's card count current without opening the book. */
  onBookCount: (bookId: string, cardCount: number) => void
}

export interface GenerationJobs {
  jobs: GenerationJob[]
  runningCount: number
  dismissed: ReadonlySet<string>
  /** Newest job for one chapter, or undefined. */
  jobFor: (bookId: string, chapterIndex: number) => GenerationJob | undefined
  start: (bookId: string, chapterIndex: number) => Promise<GenerationJob>
  cancel: (jobId: string) => Promise<GenerationJob>
  dismiss: (jobId: string) => void
  refresh: () => Promise<void>
  /** Last failed poll/sync message, shown in the task drawer. */
  error: string | null
}

function byStartedAtDesc(left: GenerationJob, right: GenerationJob): number {
  return Date.parse(right.startedAt) - Date.parse(left.startedAt)
}

function upsertJob(jobs: GenerationJob[], job: GenerationJob): GenerationJob[] {
  const index = jobs.findIndex(candidate => candidate.id === job.id)
  const next = index === -1
    ? [job, ...jobs]
    : jobs.map(candidate => (candidate.id === job.id ? job : candidate))
  return next.sort(byStartedAtDesc)
}

/** The newest job for a chapter; `jobs` is expected in newest-first order. */
export function jobForChapter(
  jobs: readonly GenerationJob[],
  bookId: string,
  chapterIndex: number,
): GenerationJob | undefined {
  return jobs.find(job => job.bookId === bookId && job.chapterIndex === chapterIndex)
}

export function useGenerationJobs({
  client,
  sessionId,
  bookId,
  onBookUpdated,
  onBookCount,
}: GenerationJobsOptions): GenerationJobs {
  const [jobs, setJobs] = useState<GenerationJob[]>([])
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set())
  const [error, setError] = useState<string | null>(null)

  const mounted = useRef(true)
  const inFlight = useRef(false)
  const synced = useRef(new Set<string>())
  const bookIdRef = useRef(bookId)
  bookIdRef.current = bookId
  const onBookUpdatedRef = useRef(onBookUpdated)
  onBookUpdatedRef.current = onBookUpdated
  const onBookCountRef = useRef(onBookCount)
  onBookCountRef.current = onBookCount

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const next = await client.listGenerationJobs()
      if (!mounted.current) return
      setJobs(current => {
        // Preserve a just-started job even if a slower list response raced it,
        // and never let an older "running" snapshot overwrite a terminal one.
        const merged = new Map(next.map(job => [job.id, job]))
        for (const job of current) {
          const known = merged.get(job.id)
          if (known === undefined) {
            merged.set(job.id, job)
            continue
          }
          if (job.status !== 'running' && known.status === 'running') {
            merged.set(job.id, job)
            continue
          }
          if (job.status === 'running' && known.status === 'running' && job.cancelling && !known.cancelling) {
            merged.set(job.id, { ...known, cancelling: true })
          }
        }
        return [...merged.values()].sort(byStartedAtDesc)
      })
      setError(null)
    } catch (failure) {
      if (!isAbortError(failure) && mounted.current) setError(errorMessage(failure))
    } finally {
      inFlight.current = false
    }
  }, [client])

  useEffect(() => {
    mounted.current = true
    void refresh()
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      mounted.current = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const hasRunning = jobs.some(job => job.status === 'running')
  useEffect(() => {
    if (!hasRunning) return
    const timer = window.setInterval(() => { void refresh() }, 1_000)
    return () => { window.clearInterval(timer) }
  }, [hasRunning, refresh])

  const jobFor = useCallback(
    (targetBookId: string, chapterIndex: number): GenerationJob | undefined => (
      jobForChapter(jobs, targetBookId, chapterIndex)
    ),
    [jobs],
  )

  const start = useCallback(async (targetBookId: string, chapterIndex: number): Promise<GenerationJob> => {
    const request: GenerateCardsRequest = { bookId: targetBookId, chapterIndex }
    if (sessionId !== undefined && sessionId !== '') request.sessionId = sessionId
    const job = await client.startGeneration(request)
    setJobs(current => upsertJob(current, job))
    setError(null)
    return job
  }, [client, sessionId])

  const cancel = useCallback(async (jobId: string): Promise<GenerationJob> => {
    const job = await client.cancelGeneration(jobId)
    setJobs(current => upsertJob(current, job))
    return job
  }, [client])

  const dismiss = useCallback((jobId: string): void => {
    setDismissed(current => {
      if (current.has(jobId)) return current
      const next = new Set(current)
      next.add(jobId)
      return next
    })
  }, [])

  // One refetch per successful job. The full `book` never rides on the poll
  // response, so a long chapter never re-sends half a megabyte every second.
  useEffect(() => {
    const booksToRefresh = new Set<string>()
    for (const job of jobs) {
      if (job.status !== 'success' || synced.current.has(job.id)) continue
      synced.current.add(job.id)
      if (job.bookCardCount !== undefined) onBookCountRef.current(job.bookId, job.bookCardCount)
      if (bookIdRef.current === job.bookId) booksToRefresh.add(job.bookId)
    }
    for (const targetBookId of booksToRefresh) {
      void client.getBook(targetBookId).then((book) => {
        if (mounted.current) onBookUpdatedRef.current(book)
      }).catch((failure: unknown) => {
        if (!isAbortError(failure) && mounted.current) {
          setError(`已生成卡片，但刷新书籍失败：${errorMessage(failure)}`)
        }
      })
    }
  }, [jobs, client])

  return {
    jobs,
    runningCount: jobs.filter(job => job.status === 'running').length,
    dismissed,
    jobFor,
    start,
    cancel,
    dismiss,
    refresh,
    error,
  }
}
