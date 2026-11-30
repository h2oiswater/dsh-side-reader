/**
 * The shelf pane: header, import affordances, book rows, and the states a
 * shelf can be in (loading, empty, failed).
 *
 * It receives every async verb from `BookshelfBody`; the only state it owns is
 * per-row delete confirmation and drag highlighting.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
  type ReactNode,
} from 'react'
import type { BookSummary, ReadingProgress } from '../../shared/types.ts'
import {
  bookMeta,
  coverInitial,
  coverPalette,
  formatImportedDate,
  progressOf,
} from '../format.ts'
import { readProgressState } from '../progress.ts'
import { AlertIcon, ShelfIcon, TaskIcon, TrashIcon, UploadIcon } from '../icons.tsx'

export type ShelfStatus = 'loading' | 'ready' | 'error'

export interface ShelfNotice {
  message: string
  retry?: () => void
}

export interface BookshelfProps {
  books: BookSummary[]
  status: ShelfStatus
  loadError: string | null
  notice: ShelfNotice | null
  importing: boolean
  openingId: string | null
  deletingId: string | null
  /** Background generation jobs: running count and retained history count. */
  tasksRunning: number
  tasksTotal: number
  onOpenTasks: () => void
  onImport: (file: File) => void
  onRetry: () => void
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onDismissNotice: () => void
  /**
   * The study-statistics board, assembled by `BookshelfBody`. A ReactNode keeps
   * this component presentational and stops every stats prop from threading down.
   */
  statsPanel?: ReactNode
}

/** What the empty content area shows. */
export function Bookshelf({
  books,
  status,
  loadError,
  notice,
  importing,
  openingId,
  deletingId,
  tasksRunning,
  tasksTotal,
  onOpenTasks,
  onImport,
  onRetry,
  onOpen,
  onDelete,
  onDismissNotice,
  statsPanel,
}: BookshelfProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const progressState = readProgressState()

  const pickFile = useCallback((): void => {
    if (importing) return
    inputRef.current?.click()
  }, [importing])

  const onInputChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (file !== undefined) onImport(file)
  }, [onImport])

  return (
    <div className="p2c-shelf">
      <header className="p2c-shelf-head">
        <div className="p2c-shelf-heading">
          <h2 className="p2c-shelf-title">书架</h2>
          {status === 'ready' && <span className="p2c-count">{books.length} 本</span>}
        </div>
        {tasksTotal > 0 && (
          <button
            type="button"
            className={`p2c-task-trigger p2c-shelf-task${tasksRunning > 0 ? ' is-running' : ''}`}
            onClick={onOpenTasks}
            aria-label={tasksRunning > 0 ? `生成任务，${tasksRunning} 个进行中` : `生成任务，共 ${tasksTotal} 项`}
            title="生成任务"
          >
            <TaskIcon size={15} />
            {tasksRunning > 0
              ? <span className="p2c-task-badge">{tasksRunning}</span>
              : <span className="p2c-task-count">{tasksTotal}</span>}
          </button>
        )}
        <button
          type="button"
          className="p2c-btn p2c-btn-primary"
          onClick={pickFile}
          disabled={importing}
          aria-label="导入 PDF"
        >
          {importing ? <span className="p2c-spinner" aria-hidden="true" /> : <UploadIcon size={13} />}
          <span>{importing ? '解析中' : '导入 PDF'}</span>
        </button>
        <input
          ref={inputRef}
          className="p2c-file-input"
          type="file"
          accept="application/pdf,.pdf"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onInputChange}
        />
      </header>

      {notice !== null && (
        <div className="p2c-shelf-notice">
          <div className="p2c-banner p2c-banner-error" role="alert">
            <AlertIcon size={14} />
            <span className="p2c-banner-body">{notice.message}</span>
            <span className="p2c-banner-actions">
              {notice.retry !== undefined && (
                <button type="button" className="p2c-text-btn" onClick={notice.retry}>重试</button>
              )}
              <button type="button" className="p2c-text-btn" onClick={onDismissNotice} aria-label="关闭提示">
                关闭
              </button>
            </span>
          </div>
        </div>
      )}

      {statsPanel !== undefined && (
        <div className="p2c-shelf-stats">{statsPanel}</div>
      )}

      {status === 'loading' ? (
        <div className="p2c-shelf-scroll" aria-busy="true" aria-label="正在读取书架">
          <div className="p2c-skeleton-list">
            {[0, 1, 2].map(index => (
              <div className="p2c-skeleton-row" key={index}>
                <span className="p2c-skeleton-cover" />
                <span className="p2c-skeleton-lines">
                  <span className="p2c-skeleton-line is-title" />
                  <span className="p2c-skeleton-line is-author" />
                  <span className="p2c-skeleton-line is-meta" />
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : status === 'error' ? (
        <div className="p2c-error-panel" role="alert">
          <span className="p2c-error-icon"><AlertIcon size={18} /></span>
          <h3 className="p2c-error-title">书架读取失败</h3>
          <p className="p2c-error-detail">{loadError ?? '请稍后再试。'}</p>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onRetry}>
            重新加载
          </button>
        </div>
      ) : books.length === 0 && !importing ? (
        <div className="p2c-empty">
          <div className="p2c-empty-intro">
            <span className="p2c-empty-mark" aria-hidden="true"><ShelfIcon size={22} /></span>
            <h3 className="p2c-empty-title">还没有导入 PDF</h3>
            <p className="p2c-empty-note">导入一本书，自动拆章并生成卡片。也可以随时切到原文对照阅读。</p>
          </div>
          <Dropzone disabled={importing} onPick={pickFile} onFile={onImport} />
        </div>
      ) : (
        <div className="p2c-shelf-scroll">
          {importing && (
            <div className="p2c-import-banner" role="status" aria-live="polite">
              <span className="p2c-spinner" aria-hidden="true" />
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <strong>正在解析 PDF，拆章并生成卡片…</strong>
                <span>请保持此标签页打开</span>
                <div className="p2c-import-track" />
              </div>
            </div>
          )}

          {books.length === 0 ? null : (
            <ul className="p2c-book-list" aria-label="图书列表">
              {books.map(book => (
                <BookRow
                  key={book.id}
                  book={book}
                  progress={progressState.books[book.id]}
                  opening={openingId === book.id}
                  deleting={deletingId === book.id}
                  onOpen={onOpen}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          )}

          {importing ? null : (
            <Dropzone compact disabled={importing} onPick={pickFile} onFile={onImport} />
          )}
          <p className="p2c-shelf-foot">阅读进度只保存在本机浏览器</p>
        </div>
      )}
    </div>
  )
}

function Dropzone({
  compact = false,
  disabled,
  onPick,
  onFile,
}: {
  compact?: boolean
  disabled: boolean
  onPick: () => void
  onFile: (file: File) => void
}) {
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  useEffect(() => {
    if (!disabled) return
    dragDepth.current = 0
    setDragging(false)
  }, [disabled])

  const onDragEnter = (event: ReactDragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    dragDepth.current += 1
    if (!disabled) setDragging(true)
  }

  const onDragLeave = (event: ReactDragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }

  const onDragOver = (event: ReactDragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
  }

  const onDrop = (event: ReactDragEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (disabled) return
    const file = event.dataTransfer.files?.[0]
    if (file !== undefined) onFile(file)
  }

  return (
    <button
      type="button"
      className={`p2c-dropzone${compact ? ' p2c-dropzone-compact' : ''}${dragging ? ' is-drag' : ''}`}
      onClick={onPick}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      disabled={disabled}
      aria-label={compact ? '继续导入 PDF' : '导入 PDF：拖入文件或点击选择'}
    >
      <span className="p2c-drop-icon"><UploadIcon size={compact ? 14 : 18} /></span>
      <span className="p2c-drop-title">{compact ? '拖入或点击继续导入 PDF' : '拖入 PDF，或点击选择文件'}</span>
      {compact
        ? <span className="p2c-drop-note">本机解析</span>
        : <span className="p2c-drop-note">PDF 仅在本机解析，不会上传到外部服务。支持拖放或文件选择。</span>}
    </button>
  )
}

function BookRow({
  book,
  progress,
  opening,
  deleting,
  onOpen,
  onDelete,
}: {
  book: BookSummary
  progress: ReadingProgress | undefined
  opening: boolean
  deleting: boolean
  onOpen: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)
  const palette = coverPalette(book.id)
  const reading = progressOf(book, progress)

  useEffect(() => {
    if (confirming) {
      wasConfirming.current = true
      cancelRef.current?.focus()
    } else if (wasConfirming.current) {
      wasConfirming.current = false
      deleteButtonRef.current?.focus()
    }
  }, [confirming])

  return (
    <li
      className={`p2c-book${confirming ? ' is-confirming' : ''}${deleting ? ' is-busy' : ''}`}
      aria-busy={deleting}
    >
      <div className="p2c-book-row">
        <button
          type="button"
          className="p2c-book-open"
          onClick={() => onOpen(book.id)}
          disabled={opening || deleting}
          aria-label={`打开《${book.title}》`}
          title={book.title}
        >
          <span
            className="p2c-cover"
            aria-hidden="true"
            style={{ backgroundImage: `linear-gradient(155deg, ${palette.from}, ${palette.to})` }}
          >
            {coverInitial(book.title)}
          </span>
          <span className="p2c-book-main">
            <span className="p2c-book-title">{book.title}</span>
            {book.author !== undefined && <span className="p2c-book-author">{book.author}</span>}
            {opening ? (
              <span className="p2c-book-meta p2c-book-opening">
                <span className="p2c-spinner" aria-hidden="true" />
                打开中…
              </span>
            ) : (
              <span className="p2c-book-meta">{bookMeta(book)}</span>
            )}
            <span className="p2c-book-foot">
              <span className="p2c-book-progress">
                <span
                  className="p2c-progress-track"
                  role="progressbar"
                  aria-label={`《${book.title}》阅读进度`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={reading.percent}
                >
                  <span className="p2c-progress-fill" style={{ width: `${reading.percent}%` }} />
                </span>
                <span className={`p2c-progress-label${reading.started ? '' : ' is-idle'}`}>{reading.label}</span>
              </span>
              <span className="p2c-book-date" title={book.importedAt}>{formatImportedDate(book.importedAt)}</span>
            </span>
          </span>
        </button>
        <button
          ref={deleteButtonRef}
          type="button"
          className="p2c-icon-btn p2c-book-delete"
          onClick={() => setConfirming(true)}
          disabled={deleting}
          aria-label={`删除《${book.title}》`}
          title="删除"
        >
          <TrashIcon size={14} />
        </button>
      </div>

      {confirming && (
        <div
          className="p2c-delete-confirm"
          role="group"
          aria-label={`确认删除《${book.title}》`}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            setConfirming(false)
          }}
        >
          <span className="p2c-delete-confirm-text">
            删除《<strong>{book.title}</strong>》及其卡片？
          </span>
          <span className="p2c-delete-actions">
            <button
              ref={cancelRef}
              type="button"
              className="p2c-btn"
              onClick={() => setConfirming(false)}
              disabled={deleting}
            >
              取消
            </button>
            <button
              type="button"
              className="p2c-btn p2c-danger-btn"
              onClick={() => {
                setConfirming(false)
                onDelete(book.id)
              }}
              disabled={deleting}
            >
              {deleting ? '删除中…' : '删除'}
            </button>
          </span>
        </div>
      )}
    </li>
  )
}
