/**
 * The reader: a fixed toolbar (back, title, card/original switch, tasks) and a
 * chapter strip over one scroll area. Chapter, card, and mode live here; the
 * two panes are presentational.
 *
 * Generation jobs live in the host and are observed by BookshelfBody. The
 * Reader only shows the newest job for the current chapter, so switching
 * chapters never cancels or hides the job itself — the toolbar badge and the
 * "still running" strip keep it visible.
 *
 * Arrow keys move the card deck while focus is inside the reader, except in
 * controls and code blocks that handle those keys themselves.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import type {
  BookDetail,
  Chapter,
  GenerationJob,
  ReadingProgress,
} from '../../shared/types.ts'
import { errorMessage, type Api } from '../api.ts'
import { chapterLabel } from '../format.ts'
import {
  readBookProgress,
  saveReadingProgress,
  type ReadingMode,
} from '../progress.ts'
import {
  AlertIcon,
  BackIcon,
  CardIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  TaskIcon,
  TextIcon,
} from '../icons.tsx'
import { CardsPane } from './CardsPane.tsx'
import { OriginalPane } from './OriginalPane.tsx'
import { SelectionPopup, type AskSelection } from './SelectionPopup.tsx'
import { selection as selectionLabels } from '../../../locale/zh.json'
import {
  GenerationPanel,
  type GenerationControls,
  type GenerationView,
} from './GenerationPanel.tsx'

/** The subset of the background-job store the Reader needs. */
export interface ReaderGeneration {
  jobs: GenerationJob[]
  dismissed: ReadonlySet<string>
  start: (chapterIndex: number) => Promise<GenerationJob>
  cancel: (jobId: string) => Promise<GenerationJob>
  dismiss: (jobId: string) => void
}

export interface ChapterJump {
  chapterIndex: number
  /** Bumped for every request so clicking the same chapter again still jumps. */
  token: number
}

export interface ReaderProps {
  book: BookDetail
  api: Api
  /** Injected by the DSH tab body; passed to model calls. */
  sessionId?: string
  onAskSelection?: AskSelection
  onBack: () => void
  generation: ReaderGeneration
  onOpenTasks: () => void
  /** Set by the task drawer's "打开这一章" action. */
  jumpRequest?: ChapterJump | null
  /**
   * Reports each card that becomes visible in cards mode. Optional so the
   * preview and any other caller keep type-checking; the study-stats recorder
   * dedupes repeats on its own side.
   */
  onCardViewed?: (chapterIndex: number, cardId: string) => void
}

interface InitialPosition {
  chapterIndex: number
  cardIndex: number
  mode: ReadingMode
}

interface LocalError {
  chapterIndex: number
  message: string
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function initialPosition(book: BookDetail): InitialPosition {
  const saved: ReadingProgress | undefined = readBookProgress(book.id)
  const chapterIndex = saved === undefined
    ? 0
    : clamp(saved.chapterIndex, 0, Math.max(0, book.chapters.length - 1))
  const chapter = book.chapters[chapterIndex]
  const cardIndex = saved === undefined
    ? 0
    : clamp(saved.cardIndex, 0, Math.max(0, (chapter?.cards.length ?? 1) - 1))
  return {
    chapterIndex,
    cardIndex,
    mode: saved?.mode === 'original' ? 'original' : 'cards',
  }
}

function hasOwnArrowKeys(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable
    || target.closest('input, textarea, select, [contenteditable="true"], .p2c-code-pre, .p2c-selection-popup') !== null
}

export function Reader({
  book,
  api,
  sessionId,
  onAskSelection,
  onBack,
  generation,
  onOpenTasks,
  jumpRequest = null,
  onCardViewed,
}: ReaderProps) {
  const [initial] = useState<InitialPosition>(() => initialPosition(book))
  const [chapterIndex, setChapterIndex] = useState<number>(initial.chapterIndex)
  const [cardIndex, setCardIndex] = useState<number>(initial.cardIndex)
  const [mode, setMode] = useState<ReadingMode>(initial.mode)
  const [scrollPage, setScrollPage] = useState<number | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [localError, setLocalError] = useState<LocalError | null>(null)
  const readerRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const chapters = book.chapters
  const currentChapter: Chapter | undefined = chapters[chapterIndex] ?? chapters[0]
  const cardCount = currentChapter?.cards.length ?? 0
  const activeCardIndex = cardIndex < cardCount ? cardIndex : 0
  const currentCard = currentChapter?.cards[activeCardIndex]
  const navigateCards = mode === 'cards' && cardCount > 0

  const runningCount = generation.jobs.filter(job => job.status === 'running').length
  const currentJob = useMemo(() => (
    generation.jobs.find(job => job.bookId === book.id && job.chapterIndex === chapterIndex)
  ), [generation.jobs, book.id, chapterIndex])
  const visibleJob = currentJob !== undefined && !generation.dismissed.has(currentJob.id)
    ? currentJob
    : null

  useEffect(() => {
    if (currentChapter === undefined) return
    saveReadingProgress(book.id, { chapterIndex, cardIndex, mode })
  }, [book.id, chapterIndex, cardIndex, mode, currentChapter])

  // Changing chapters only resets local confirmation/errors. A host job keeps
  // running; its panel reappears when the reader returns to that chapter.
  useEffect(() => {
    setConfirming(false)
    setPending(false)
    setLocalError(null)
  }, [chapterIndex])

  // The task drawer can ask the reader to jump to the chapter a job produced.
  useEffect(() => {
    if (jumpRequest === null) return
    setChapterIndex(clamp(jumpRequest.chapterIndex, 0, Math.max(0, chapters.length - 1)))
    setCardIndex(0)
    setMode('cards')
    setScrollPage(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [jumpRequest, chapters.length])

  // A generated deck may be shorter than the auto deck the reader was on.
  useEffect(() => {
    const count = currentChapter?.cards.length ?? 0
    if (count > 0 && cardIndex > count - 1) setCardIndex(count - 1)
  }, [currentChapter, cardIndex])

  // Report the visible card for study statistics. Cards mode only: reading the
  // original text is not "learning a card". The recorder dedupes, so switching
  // back and forth or revisiting the same card cannot inflate the count. The
  // callback rides a ref so an inline lambda cannot re-fire the effect.
  const cardViewedRef = useRef(onCardViewed)
  cardViewedRef.current = onCardViewed
  const activeCardId = currentCard?.id ?? null
  useEffect(() => {
    if (mode !== 'cards' || activeCardId === null) return
    cardViewedRef.current?.(chapterIndex, activeCardId)
  }, [mode, chapterIndex, activeCardId])

  const goToChapter = useCallback((next: number): void => {
    if (chapters.length === 0) return
    setChapterIndex(clamp(next, 0, chapters.length - 1))
    setCardIndex(0)
    setScrollPage(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [chapters.length])

  const goToCard = (next: number): void => {
    if (next < 0 || next >= cardCount || next === activeCardIndex) return
    setCardIndex(next)
    scrollRef.current?.scrollTo({ top: 0 })
  }

  const showOriginal = useCallback((page: number | null): void => {
    setMode('original')
    setScrollPage(page)
  }, [])

  const showCards = useCallback((): void => {
    setMode('cards')
    setScrollPage(null)
    scrollRef.current?.scrollTo({ top: 0 })
  }, [])

  const switchMode = useCallback((next: ReadingMode): void => {
    if (next === mode) return
    if (next === 'original') showOriginal(currentCard?.page ?? null)
    else showCards()
  }, [mode, currentCard, showOriginal, showCards])

  const onScrolled = useCallback((): void => { setScrollPage(null) }, [])

  const beginGeneration = useCallback((): void => {
    setLocalError(null)
    setConfirming(true)
  }, [])

  const startGeneration = useCallback(async (): Promise<void> => {
    const targetChapter = chapterIndex
    setConfirming(false)
    setPending(true)
    setLocalError(null)
    try {
      await generation.start(targetChapter)
    } catch (error) {
      setLocalError({ chapterIndex: targetChapter, message: errorMessage(error) })
    } finally {
      setPending(false)
    }
  }, [chapterIndex, generation.start])

  const cancelGeneration = useCallback(async (): Promise<void> => {
    if (visibleJob === null) return
    try {
      await generation.cancel(visibleJob.id)
    } catch (error) {
      setLocalError({ chapterIndex, message: errorMessage(error) })
    }
  }, [chapterIndex, generation.cancel, visibleJob])

  const dismissGeneration = useCallback((): void => {
    if (visibleJob !== null) generation.dismiss(visibleJob.id)
    setLocalError(null)
  }, [generation.dismiss, visibleJob])

  const retryGeneration = useCallback((): void => {
    setLocalError(null)
    void startGeneration()
  }, [startGeneration])

  const localMessage = localError !== null && localError.chapterIndex === chapterIndex
    ? localError.message
    : null

  const view: GenerationView = {
    job: visibleJob,
    confirming,
    pending,
    error: localMessage,
  }

  const generationControls: GenerationControls = {
    view,
    onStart: beginGeneration,
    onConfirm: () => { void startGeneration() },
    onCancelConfirm: () => { setConfirming(false) },
    onCancelRun: () => { void cancelGeneration() },
    onRetry: retryGeneration,
    onRegenerate: beginGeneration,
    onDismiss: dismissGeneration,
    onOpenTasks,
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (!navigateCards) return
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (hasOwnArrowKeys(event.target)) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = activeCardIndex + (event.key === 'ArrowLeft' ? -1 : 1)
    if (next < 0 || next >= cardCount) return
    if (event.target instanceof Element && event.target.closest('.p2c-paper-card') !== null) {
      scrollRef.current?.focus({ preventScroll: true })
    }
    goToCard(next)
  }

  const lowConfidence = book.detection.confidence === 'low'
  const warnings = book.detection.warnings ?? []

  return (
    <div
      className="p2c-reader"
      ref={readerRef}
      role="region"
      aria-label={`《${book.title}》阅读器`}
      onKeyDown={onKeyDown}
    >
      <header className="p2c-reader-toolbar">
        <button type="button" className="p2c-icon-btn" onClick={onBack} aria-label="返回书架" title="返回书架">
          <BackIcon size={16} />
        </button>
        <div className="p2c-reader-heading">
          <span className="p2c-reader-title" title={book.title}>{book.title}</span>
          <span className="p2c-reader-subtitle">
            {book.chapterCount} 章 · {book.cardCount} 张卡
          </span>
        </div>
        <button
          type="button"
          className={`p2c-task-trigger${runningCount > 0 ? ' is-running' : ''}`}
          onClick={onOpenTasks}
          aria-label={runningCount > 0 ? `生成任务，${runningCount} 个进行中` : '生成任务'}
          title="生成任务"
        >
          <TaskIcon size={15} />
          {runningCount > 0 && <span className="p2c-task-badge">{runningCount}</span>}
        </button>
        <div className="p2c-segment" role="group" aria-label="阅读模式">
          <button
            type="button"
            aria-pressed={mode === 'cards'}
            onClick={() => switchMode('cards')}
          >
            <CardIcon size={12} />
            <span>卡片</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'original'}
            onClick={() => switchMode('original')}
          >
            <TextIcon size={12} />
            <span>原文</span>
          </button>
        </div>
      </header>

      {currentChapter === undefined ? (
        <div className="p2c-error-panel" role="status">
          <span className="p2c-error-icon"><AlertIcon size={18} /></span>
          <h3 className="p2c-error-title">这本书还没有可阅读的章节</h3>
          <p className="p2c-error-detail">解析结果为空，可以先返回书架，删除后重新导入。</p>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onBack}>返回书架</button>
        </div>
      ) : (
        <>
          {runningCount > 0 && visibleJob?.status !== 'running' && (
            <button type="button" className="p2c-reader-taskline" onClick={onOpenTasks}>
              <span className="p2c-spinner" aria-hidden="true" />
              <span className="p2c-reader-taskline-text">
                后台还有 {runningCount} 个生成任务在运行
              </span>
              <span className="p2c-reader-taskline-link">查看</span>
            </button>
          )}

          {lowConfidence && (
            <div className="p2c-reader-note" role="note">
              <AlertIcon size={13} />
              <span className="p2c-reader-note-text">
                {mode === 'cards'
                  ? '自动拆章置信度较低，可先读原文。'
                  : '自动拆章置信度较低，章节边界可能不准确，可对照页码检查。'}
                {warnings.length > 0 && (
                  <span className="p2c-reader-note-warnings">{warnings.join(' · ')}</span>
                )}
              </span>
              {mode === 'cards' && (
                <button
                  type="button"
                  className="p2c-text-btn"
                  onClick={() => { showOriginal(null); scrollRef.current?.scrollTo({ top: 0 }) }}
                >
                  读原文
                </button>
              )}
            </div>
          )}

          <span className="p2c-reader-announcement" role="status">
            {navigateCards ? `第 ${activeCardIndex + 1} 张，共 ${cardCount} 张` : ''}
          </span>
          <div
            className={`p2c-reader-scroll p2c-scroll${mode === 'original' ? ' is-original' : ''}`}
            ref={scrollRef}
            tabIndex={mode === 'original' ? 0 : -1}
          >
            <div className="p2c-reader-flow">
              <div className="p2c-reader-content">
                {mode === 'cards' ? (
                  <CardsPane
                    chapter={currentChapter}
                    chapterPosition={chapterIndex}
                    bookId={book.id}
                    api={api}
                    {...(sessionId === undefined ? {} : { sessionId })}
                    cardIndex={activeCardIndex}
                    onShowOriginal={showOriginal}
                    generation={generationControls}
                  />
                ) : (
                  <OriginalPane
                    chapter={currentChapter}
                    language={book.language}
                    scrollPage={scrollPage}
                    scrollRef={scrollRef}
                    onScrolled={onScrolled}
                    onBackToCards={showCards}
                  />
                )}
              </div>

              <nav className="p2c-chapterbar" aria-label="阅读导航">
                <button
                  type="button"
                  className={navigateCards ? "p2c-icon-btn p2c-card-step" : "p2c-icon-btn"}
                  onClick={() => navigateCards ? goToCard(activeCardIndex - 1) : goToChapter(chapterIndex - 1)}
                  disabled={navigateCards ? activeCardIndex === 0 : chapterIndex <= 0}
                  aria-label={navigateCards ? '上一张卡片' : '上一章'}
                  title={navigateCards ? '上一张卡片' : '上一章'}
                >
                  <ChevronLeftIcon size={15} />
                  {navigateCards && <span>上一张</span>}
                </button>
                <div className="p2c-select-wrap" title={currentChapter.title}>
                  <div className="p2c-chapter-caption" aria-hidden="true">
                    <span className="p2c-chapter-name">{currentChapter.title}</span>
                    <span className="p2c-chapter-position">第 {currentChapter.index}/{chapters.length} 章</span>
                  </div>
                  <select
                    className="p2c-chapter-select"
                    value={chapterIndex}
                    onChange={(event) => goToChapter(Number(event.currentTarget.value))}
                    aria-label="选择章节"
                  >
                    {chapters.map((chapter, index) => (
                      <option value={index} key={`${chapter.index}-${chapter.title}`}>
                        {chapterLabel(chapter, chapters.length)}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon size={13} />
                </div>
                <button
                  type="button"
                  className={navigateCards ? "p2c-icon-btn p2c-card-step" : "p2c-icon-btn"}
                  onClick={() => navigateCards ? goToCard(activeCardIndex + 1) : goToChapter(chapterIndex + 1)}
                  disabled={navigateCards ? activeCardIndex >= cardCount - 1 : chapterIndex >= chapters.length - 1}
                  aria-label={navigateCards ? '下一张卡片' : '下一章'}
                  title={navigateCards ? '下一张卡片' : '下一章'}
                >
                  {navigateCards && <span>下一张</span>}
                  <ChevronRightIcon size={15} />
                </button>
              </nav>
            </div>
          </div>
          <SelectionPopup
            key={`${mode}:${chapterIndex}:${activeCardId ?? ''}`}
            readerRef={readerRef}
            scrollRef={scrollRef}
            api={api}
            sessionId={sessionId}
            title={book.title}
            detail={`${currentChapter.title} · ${mode === 'cards' ? selectionLabels.card : selectionLabels.original}`}
            onAskSelection={onAskSelection}
          />
        </>
      )}
    </div>
  )
}
