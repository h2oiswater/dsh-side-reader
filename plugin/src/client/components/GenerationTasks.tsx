/**
 * The background generation task drawer.
 *
 * Opens from the reader toolbar and the shelf header. It is the "watch it run"
 * surface the old inline panel could not provide: every job keeps its elapsed
 * time and final result here even while the reader is on another chapter.
 */
import { useEffect, useRef } from 'react'
import type { GenerationJob } from '../../shared/types.ts'
import { CloseIcon, TaskIcon } from '../icons.tsx'
import { formatElapsed } from './GenerationPanel.tsx'

export interface GenerationTasksProps {
  open: boolean
  jobs: GenerationJob[]
  /** Poll/refresh failure or a failed cancel request, if any. */
  error: string | null
  onClose: () => void
  onCancel: (jobId: string) => void
  onOpenJob: (job: GenerationJob) => void
}

const STATUS_LABEL: Record<GenerationJob['status'], string> = {
  running: '生成中',
  success: '已完成',
  error: '失败',
  cancelled: '已取消',
}

function timeOf(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function chapterLabel(job: GenerationJob): string {
  // Match the reader's chapter selector, which counts positions rather than
  // the printed chapter number (they differ in some books).
  return `第 ${job.chapterIndex + 1} 章 · ${job.chapterTitle}`
}

function jobMeta(job: GenerationJob): string {
  const parts: string[] = []
  if (job.status === 'running') {
    parts.push(job.cancelling ? '正在取消…' : `已用 ${formatElapsed(job.elapsedMs)}`)
  } else {
    parts.push(formatElapsed(job.elapsedMs))
  }
  if (job.chapterCardCount !== undefined) parts.push(`${job.chapterCardCount} 张卡`)
  if (job.meta !== undefined) parts.push(`${job.meta.provider} / ${job.meta.model}`)
  return parts.join(' · ')
}

export function GenerationTasks({
  open,
  jobs,
  error,
  onClose,
  onCancel,
  onOpenJob,
}: GenerationTasksProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown) }
  }, [open, onClose])

  if (!open) return null

  const running = jobs.filter(job => job.status === 'running').length
  const ordered = [...jobs].sort((left, right) => {
    if ((left.status === 'running') !== (right.status === 'running')) {
      return left.status === 'running' ? -1 : 1
    }
    return Date.parse(right.startedAt) - Date.parse(left.startedAt)
  })

  return (
    <div className="p2c-task-overlay" role="presentation" onMouseDown={onClose}>
      <aside
        className="p2c-task-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby="p2c-task-title"
        onMouseDown={(event) => { event.stopPropagation() }}
      >
        <header className="p2c-task-head">
          <span className="p2c-task-mark" aria-hidden="true"><TaskIcon size={16} /></span>
          <div className="p2c-task-heading">
            <h3 className="p2c-task-title" id="p2c-task-title">生成任务</h3>
            <p className="p2c-task-sub">
              {running > 0 ? `${running} 个在后台运行` : '后台运行，切章或回到书架都不会中断'}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="p2c-icon-btn p2c-task-close"
            onClick={onClose}
            aria-label="关闭生成任务"
            title="关闭"
          >
            <CloseIcon size={15} />
          </button>
        </header>

        {error !== null && (
          <div className="p2c-task-sync-error" role="alert">
            {error}
          </div>
        )}

        <div className="p2c-task-scroll p2c-scroll">
          {ordered.length === 0 ? (
            <div className="p2c-task-empty">
              <span className="p2c-task-empty-icon"><TaskIcon size={20} /></span>
              <p className="p2c-task-empty-title">还没有生成任务</p>
              <p className="p2c-task-empty-note">
                在任一章的速读卡上点「生成精读卡」，任务就会出现在这里；可以随时切章或回书架看它完成。
              </p>
            </div>
          ) : (
            <ul className="p2c-task-list" aria-label="生成任务列表">
              {ordered.map((job) => (
                <li className={`p2c-task-row is-${job.status}`} key={job.id}>
                  <div className="p2c-task-row-head">
                    <span className={`p2c-task-dot is-${job.status}`} aria-hidden="true" />
                    <div className="p2c-task-row-main">
                      <span className="p2c-task-row-chapter">{chapterLabel(job)}</span>
                      <span className="p2c-task-row-meta">
                        {job.bookTitle} · {jobMeta(job)} · {timeOf(job.startedAt)}
                      </span>
                    </div>
                    <span className={`p2c-task-status is-${job.status}`}>
                      {job.status === 'running' && job.cancelling ? '取消中' : STATUS_LABEL[job.status]}
                    </span>
                  </div>

                  {job.status === 'running' && (
                    <div className="p2c-task-track" aria-hidden="true" />
                  )}

                  {job.error !== undefined && (
                    <p className="p2c-task-row-error">{job.error.message}</p>
                  )}
                  {job.status === 'success' && job.meta !== undefined && job.meta.warnings.length > 0 && (
                    <p className="p2c-task-row-warn">{job.meta.warnings.join(' · ')}</p>
                  )}

                  <div className="p2c-task-row-actions">
                    {job.status === 'running' ? (
                      <button
                        type="button"
                        className="p2c-text-btn"
                        onClick={() => onCancel(job.id)}
                        disabled={job.cancelling}
                      >
                        {job.cancelling ? '取消中…' : '取消任务'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="p2c-text-btn"
                        onClick={() => onOpenJob(job)}
                      >
                        打开这一章
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="p2c-task-foot">
          任务由本机 DSH 进程执行。关闭这个页面不会中断；DSH 重启会丢失尚未完成的任务。
        </p>
      </aside>
    </div>
  )
}
