/**
 * The tab body: shelf <-> reader orchestration, all network state, and the
 * reading-progress bridge. `api` is optional so the preview can inject an
 * in-memory fixture while production uses `api.ts`.
 *
 * Background generation jobs are owned here, above the shelf/reader switch, so
 * they survive chapter changes, returning to the shelf, and (because the host
 * keeps them) a page reload.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BookDetail, BookSummary, GenerationJob } from '../../shared/types.ts'
import { errorMessage, httpApi, isAbortError, type Api } from '../api.ts'
import { forgetReadingProgress, readProgressState } from '../progress.ts'
import { usePluginStyles } from '../styles.ts'
import { useGenerationJobs } from '../useGenerationJobs.ts'
import { useStudyStats } from '../useStudyStats.ts'
import { Bookshelf, type ShelfNotice, type ShelfStatus } from './Bookshelf.tsx'
import { GenerationTasks } from './GenerationTasks.tsx'
import { Reader, type ChapterJump, type ReaderGeneration } from './Reader.tsx'
import { StatsBoard } from './StatsBoard.tsx'
import type { AskSelection } from './SelectionPopup.tsx'

export interface BookshelfBodyProps {
  api?: Api
  /** Session id injected by the DSH tab body; the host resolves its model. */
  sessionId?: string
  onAskSelection?: AskSelection
}

function sortBooks(books: BookSummary[]): BookSummary[] {
  return [...books].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt))
}

function looksLikePdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

export function BookshelfBody({ api, sessionId, onAskSelection }: BookshelfBodyProps = {}) {
  const client = api ?? httpApi
  usePluginStyles()

  const [books, setBooks] = useState<BookSummary[]>([])
  const [status, setStatus] = useState<ShelfStatus>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<ShelfNotice | null>(null)
  const [importing, setImporting] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [readerBook, setReaderBook] = useState<BookDetail | null>(null)
  const [jumpRequest, setJumpRequest] = useState<ChapterJump | null>(null)
  const [tasksOpen, setTasksOpen] = useState(false)
  const [taskError, setTaskError] = useState<string | null>(null)

  const shelfRequest = useRef(0)
  const shelfAbort = useRef<AbortController | null>(null)
  const openAbort = useRef<AbortController | null>(null)
  const importAbort = useRef<AbortController | null>(null)
  const lastFile = useRef<File | null>(null)
  const autoOpened = useRef(false)
  const jumpToken = useRef(0)

  useEffect(() => () => {
    shelfRequest.current += 1
    shelfAbort.current?.abort()
    openAbort.current?.abort()
    importAbort.current?.abort()
  }, [])

  /** Keep the reader and one shelf row in step with the host's new book. */
  const handleBookUpdated = useCallback((updated: BookDetail): void => {
    setReaderBook(current => (current !== null && current.id === updated.id ? updated : current))
    setBooks(current => current.map((book) => (
      book.id === updated.id
        ? { ...book, cardCount: updated.cardCount, chapterCount: updated.chapterCount }
        : book
    )))
  }, [])

  const handleBookCount = useCallback((bookId: string, cardCount: number): void => {
    setBooks(current => current.map(book => (
      book.id === bookId ? { ...book, cardCount } : book
    )))
  }, [])

  const generation = useGenerationJobs({
    client,
    ...(sessionId === undefined ? {} : { sessionId }),
    bookId: readerBook?.id ?? null,
    onBookUpdated: handleBookUpdated,
    onBookCount: handleBookCount,
  })

  // Study statistics live above the shelf/reader switch: the recorder keeps the
  // open book while reading, and the shelf keeps the board visible after coming
  // back (even when every book was deleted, since history survives deletion).
  const study = useStudyStats({
    api: client,
    book: readerBook === null ? null : { id: readerBook.id, title: readerBook.title },
  })

  const jumpToChapter = useCallback((chapterIndex: number): void => {
    jumpToken.current += 1
    setJumpRequest({ chapterIndex, token: jumpToken.current })
  }, [])

  const openBook = useCallback(async (id: string, chapterIndex?: number): Promise<void> => {
    openAbort.current?.abort()
    const controller = new AbortController()
    openAbort.current = controller
    setOpeningId(id)
    setNotice(null)
    try {
      const detail = await client.getBook(id, controller.signal)
      if (!controller.signal.aborted) {
        setReaderBook(detail)
        if (chapterIndex !== undefined) jumpToChapter(chapterIndex)
        // Opening may have migrated the stored cards (e.g. curated decks), so
        // keep the shelf row's counts in step with the detail we just loaded.
        setBooks(current => current.map(entry => (
          entry.id === detail.id
            ? {
                ...entry,
                title: detail.title,
                ...(detail.author === undefined ? {} : { author: detail.author }),
                pageCount: detail.pageCount,
                chapterCount: detail.chapterCount,
                cardCount: detail.cardCount,
                detection: detail.detection,
              }
            : entry
        )))
      }
    } catch (error) {
      if (isAbortError(error)) return
      setNotice({
        message: `打开失败：${errorMessage(error)}`,
        retry: () => { void openBook(id) },
      })
    } finally {
      if (!controller.signal.aborted) setOpeningId(null)
    }
  }, [client, jumpToChapter])

  const loadShelf = useCallback(async (options: { autoOpen: boolean }): Promise<void> => {
    const requestId = shelfRequest.current + 1
    shelfRequest.current = requestId
    shelfAbort.current?.abort()
    const controller = new AbortController()
    shelfAbort.current = controller
    setStatus('loading')
    setLoadError(null)
    try {
      const list = await client.listBooks(controller.signal)
      if (requestId !== shelfRequest.current) return
      setBooks(sortBooks(list))
      setStatus('ready')
      if (options.autoOpen && !autoOpened.current) {
        autoOpened.current = true
        const savedId = readProgressState().lastBookId
        if (savedId !== undefined && list.some(book => book.id === savedId)) {
          await openBook(savedId)
        }
      }
    } catch (error) {
      if (isAbortError(error) || requestId !== shelfRequest.current) return
      setLoadError(errorMessage(error))
      setStatus('error')
    }
  }, [client, openBook])

  useEffect(() => {
    void loadShelf({ autoOpen: true })
  }, [loadShelf])

  const runImport = useCallback(async (file: File): Promise<void> => {
    lastFile.current = file
    importAbort.current?.abort()
    const controller = new AbortController()
    importAbort.current = controller
    setImporting(true)
    setNotice(null)
    try {
      const summary = await client.importPdf(file, controller.signal)
      setBooks(current => sortBooks([summary, ...current.filter(book => book.id !== summary.id)]))
      setStatus('ready')
      try {
        const detail = await client.getBook(summary.id, controller.signal)
        if (!controller.signal.aborted) setReaderBook(detail)
      } catch (error) {
        if (!isAbortError(error)) {
          setNotice({
            message: `已导入《${summary.title}》，但打开失败：${errorMessage(error)}`,
            retry: () => { void openBook(summary.id) },
          })
        }
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice({
          message: `导入失败：${errorMessage(error)}`,
          retry: () => {
            const retryFile = lastFile.current
            if (retryFile !== null) void runImport(retryFile)
          },
        })
      }
    } finally {
      if (!controller.signal.aborted) setImporting(false)
    }
  }, [client, openBook])

  const handleFile = useCallback((file: File): void => {
    if (!looksLikePdf(file)) {
      setNotice({ message: '只支持 PDF 文件，请重新选择。' })
      return
    }
    void runImport(file)
  }, [runImport])

  const deleteBook = useCallback(async (id: string): Promise<void> => {
    setDeletingId(id)
    setNotice(null)
    try {
      await client.deleteBook(id)
      forgetReadingProgress(id)
      setBooks(current => current.filter(book => book.id !== id))
    } catch (error) {
      setNotice({
        message: `删除失败：${errorMessage(error)}`,
        retry: () => { void deleteBook(id) },
      })
    } finally {
      setDeletingId(null)
    }
  }, [client])

  const openTasks = useCallback((): void => {
    setTaskError(null)
    setTasksOpen(true)
  }, [])

  const closeTasks = useCallback((): void => {
    setTasksOpen(false)
    setTaskError(null)
  }, [])

  const cancelTask = useCallback((jobId: string): void => {
    setTaskError(null)
    void generation.cancel(jobId).catch((error: unknown) => {
      setTaskError(`取消失败：${errorMessage(error)}`)
    })
  }, [generation.cancel])

  /** Open the book/chapter a finished job produced. */
  const openJobChapter = useCallback((job: GenerationJob): void => {
    setTasksOpen(false)
    setTaskError(null)
    if (readerBook !== null && readerBook.id === job.bookId) {
      jumpToChapter(job.chapterIndex)
      return
    }
    void openBook(job.bookId, job.chapterIndex)
  }, [jumpToChapter, openBook, readerBook])

  const readerGeneration = useMemo<ReaderGeneration | null>(() => (
    readerBook === null
      ? null
      : {
          jobs: generation.jobs,
          dismissed: generation.dismissed,
          start: (chapterIndex: number) => generation.start(readerBook.id, chapterIndex),
          cancel: generation.cancel,
          dismiss: generation.dismiss,
        }
  ), [generation.jobs, generation.dismissed, generation.start, generation.cancel, generation.dismiss, readerBook])

  // The board shows whenever the shelf has content to show it next to, and also
  // when every book is gone but the history is not: deleting a book keeps the
  // days it was read, so the shelf is not empty in that sense.
  const showStats = status === 'ready'
    && (books.length > 0 || (study.stats?.totals.activeDays ?? 0) > 0)

  const statsPanel = showStats
    ? (
        <StatsBoard
          stats={study.stats}
          loading={study.loading}
          error={study.error}
          onRefresh={study.refresh}
          refreshing={study.refreshing}
        />
      )
    : undefined

  return (
    <div className="p2c-root">
      {readerBook === null || readerGeneration === null ? (
        <Bookshelf
          books={books}
          status={status}
          loadError={loadError}
          notice={notice}
          importing={importing}
          openingId={openingId}
          deletingId={deletingId}
          tasksRunning={generation.runningCount}
          tasksTotal={generation.jobs.length}
          onOpenTasks={openTasks}
          onImport={handleFile}
          onRetry={() => { void loadShelf({ autoOpen: true }) }}
          onOpen={(id) => { void openBook(id) }}
          onDelete={(id) => { void deleteBook(id) }}
          onDismissNotice={() => { setNotice(null) }}
          {...(statsPanel === undefined ? {} : { statsPanel })}
        />
      ) : (
        <Reader
          key={readerBook.id}
          book={readerBook}
          api={client}
          {...(sessionId === undefined ? {} : { sessionId })}
          {...(onAskSelection === undefined ? {} : { onAskSelection })}
          generation={readerGeneration}
          jumpRequest={jumpRequest}
          onOpenTasks={openTasks}
          onCardViewed={study.markCard}
          onBack={() => {
            setReaderBook(null)
            setJumpRequest(null)
            setTasksOpen(false)
          }}
        />
      )}

      <GenerationTasks
        open={tasksOpen}
        jobs={generation.jobs}
        error={taskError ?? generation.error}
        onClose={closeTasks}
        onCancel={cancelTask}
        onOpenJob={openJobChapter}
      />
    </div>
  )
}
