/**
 * On-demand rich-card generation: the compact callout above the deck, its
 * inline confirmation, the running progress panel, and the success/error/
 * cancelled lines.
 *
 * The Reader no longer owns the request: the host runs a background job and
 * the Reader only maps the newest job for the current chapter into this view.
 * That is why switching chapters cannot drop a running generation.
 */
import type { Chapter, GenerationJob, GenerationMeta } from '../../shared/types.ts'
import { formatCount } from '../format.ts'
import { AlertIcon, CardIcon, CheckIcon, TaskIcon } from '../icons.tsx'

/** Everything the panel needs; the Reader derives it from one job snapshot. */
export interface GenerationView {
  job: GenerationJob | null
  /** Confirmation is open; no network call has happened yet. */
  confirming: boolean
  /** The start request is in flight and has not returned a job yet. */
  pending: boolean
  /** A local failure (start/cancel request), not the job's own error. */
  error: string | null
}

export interface GenerationControls {
  view: GenerationView
  onStart: () => void
  onConfirm: () => void
  onCancelConfirm: () => void
  onCancelRun: () => void
  onRetry: () => void
  onRegenerate: () => void
  onDismiss: () => void
  onOpenTasks: () => void
}

export interface GenerationPanelProps extends GenerationControls {
  chapter: Chapter
}

type ChapterDeck = 'auto' | 'curated' | 'llm' | 'mixed'

function chapterDeck(chapter: Chapter): ChapterDeck {
  const cards = chapter.cards
  if (cards.length === 0) return 'auto'
  if (cards.every(card => card.origin === 'auto')) return 'auto'
  if (cards.every(card => card.origin === 'curated')) return 'curated'
  if (cards.every(card => card.origin === 'llm')) return 'llm'
  return 'mixed'
}

function chapterChars(chapter: Chapter): number {
  return chapter.blocks.reduce((total, block) => total + block.text.length, 0)
}

export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, ms) / 1000
  if (seconds < 10) return `${seconds.toFixed(1)} 秒`
  return `${Math.round(seconds)} 秒`
}

function successDetail(meta: GenerationMeta): string[] {
  const parts = [`${meta.provider} / ${meta.model}`, formatElapsed(meta.elapsedMs)]
  if (meta.repaired) parts.push('修复 1 轮')
  if (meta.dropped > 0) parts.push(`丢弃 ${meta.dropped} 张`)
  if (meta.truncated) parts.push('正文已截断')
  return parts
}

function runningPanel(state: GenerationView, onCancelRun: () => void, onOpenTasks: () => void) {
  const job = state.job
  const elapsed = state.pending ? 0 : (job?.elapsedMs ?? 0)
  const cancelling = job?.cancelling === true
  return (
    <section className="p2c-gen p2c-gen-running" role="status" aria-live="polite">
      <div className="p2c-gen-row">
        <span className="p2c-spinner" aria-hidden="true" />
        <div className="p2c-gen-text">
          <span className="p2c-gen-title">
            {state.pending ? '正在创建后台任务…' : '正在后台生成精读卡…'}
          </span>
          <span className="p2c-gen-sub">
            {state.pending
              ? '当前 DSH 模型 · 很快开始'
              : (
                <>
                  当前 DSH 模型 · 已用 <span className="p2c-gen-elapsed">{Math.round(elapsed / 1000)}</span> 秒
                  <span className="p2c-gen-hint"> · 通常需要 30–120 秒</span>
                </>
              )}
          </span>
          <span className="p2c-gen-tasknote">
            可以切到别的章节或回到书架，生成会在后台继续。
          </span>
        </div>
        {!state.pending && job !== null && (
          <button
            type="button"
            className="p2c-text-btn"
            onClick={onCancelRun}
            disabled={cancelling}
          >
            {cancelling ? '取消中…' : '取消'}
          </button>
        )}
      </div>
      <div className="p2c-gen-track" aria-hidden="true" />
      <button type="button" className="p2c-gen-tasklink" onClick={onOpenTasks}>
        <TaskIcon size={12} />
        查看生成任务
      </button>
    </section>
  )
}

export function GenerationPanel({
  chapter,
  view,
  onStart,
  onConfirm,
  onCancelConfirm,
  onCancelRun,
  onRetry,
  onRegenerate,
  onDismiss,
  onOpenTasks,
}: GenerationPanelProps) {
  const deck = chapterDeck(chapter)
  const chars = chapterChars(chapter)
  const job = view.job

  if (view.confirming) {
    return (
      <section className="p2c-gen p2c-gen-confirm" role="group" aria-label="确认生成精读卡">
        <div className="p2c-gen-title">用当前 DSH 模型重写这一章？</div>
        <p className="p2c-gen-copy">
          会把第 {chapter.index} 章正文（约 {formatCount(chars)} 字）发送给当前 DSH 模型，
          生成 4–8 张问答精读卡。原来这一章的速读卡会被替换。
        </p>
        <p className="p2c-gen-privacy">
          生成会在后台进行，切到别的章节或回到书架都不会中断；稍后可在「生成任务」里查看结果。
          只发送本章文字，PDF 文件、阅读进度和笔记都留在本机。
        </p>
        <div className="p2c-gen-actions">
          <button type="button" className="p2c-btn" onClick={onCancelConfirm}>取消</button>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onConfirm}>开始生成</button>
        </div>
      </section>
    )
  }

  if (view.pending || job?.status === 'running') {
    return runningPanel(view, onCancelRun, onOpenTasks)
  }

  if (job?.status === 'success' && view.error === null) {
    const meta = job.meta
    const detail = meta === null || meta === undefined ? [] : successDetail(meta)
    const warnings = meta?.warnings ?? []
    const count = job.chapterCardCount ?? chapter.cards.length
    return (
      <section className="p2c-gen p2c-gen-success" role="status" aria-live="polite">
        <div className="p2c-gen-row">
          <span className="p2c-gen-icon" aria-hidden="true"><CheckIcon size={13} /></span>
          <div className="p2c-gen-text">
            <span className="p2c-gen-title">已生成 {count} 张问答精读卡</span>
            {detail.length > 0 && <span className="p2c-gen-sub">{detail.join(' · ')}</span>}
            {warnings.length > 0 && (
              <span className="p2c-gen-sub p2c-gen-warnings">{warnings.join(' · ')}</span>
            )}
          </div>
        </div>
        <div className="p2c-gen-actions">
          <button type="button" className="p2c-text-btn" onClick={onOpenTasks}>生成任务</button>
          <button type="button" className="p2c-text-btn" onClick={onDismiss}>关闭</button>
          <button type="button" className="p2c-text-btn" onClick={onRegenerate}>重新生成</button>
        </div>
      </section>
    )
  }

  if (job?.status === 'cancelled' && view.error === null) {
    return (
      <section className="p2c-gen p2c-gen-cancelled" role="status">
        <div className="p2c-gen-row">
          <span className="p2c-gen-icon" aria-hidden="true"><CardIcon size={13} /></span>
          <div className="p2c-gen-text">
            <span className="p2c-gen-title">已取消后台生成</span>
            <span className="p2c-gen-sub">这一章原有的速读卡保持不变。</span>
          </div>
        </div>
        <div className="p2c-gen-actions">
          <button type="button" className="p2c-text-btn" onClick={onDismiss}>关闭</button>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onRetry}>重新生成</button>
        </div>
      </section>
    )
  }

  if (job?.status === 'error' || view.error !== null) {
    const message = view.error ?? job?.error?.message ?? '请稍后再试。'
    return (
      <section className="p2c-gen p2c-gen-error" role="alert">
        <div className="p2c-gen-row">
          <span className="p2c-gen-icon" aria-hidden="true"><AlertIcon size={13} /></span>
          <div className="p2c-gen-text">
            <span className="p2c-gen-title">生成失败</span>
            <span className="p2c-gen-sub">{message}</span>
            {job?.error?.code !== undefined && (
              <span className="p2c-gen-sub p2c-gen-code">错误码：{job.error.code}</span>
            )}
          </div>
        </div>
        <div className="p2c-gen-actions">
          <button type="button" className="p2c-text-btn" onClick={onOpenTasks}>生成任务</button>
          <button type="button" className="p2c-text-btn" onClick={onDismiss}>关闭</button>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onRetry}>重试</button>
        </div>
      </section>
    )
  }

  if (deck === 'curated') {
    return (
      <div className="p2c-gen-badges">
        <span className="p2c-chapter-badge is-curated">手写精读</span>
        <span className="p2c-chapter-badge-note">{chapter.cards.length} 张问答精读卡</span>
      </div>
    )
  }
  if (deck === 'llm') {
    return (
      <div className="p2c-gen-badges">
        <span className="p2c-chapter-badge is-llm">模型精读</span>
        <span className="p2c-chapter-badge-note">{chapter.cards.length} 张问答精读卡</span>
        <button type="button" className="p2c-text-btn p2c-gen-regenerate" onClick={onRegenerate}>
          重新生成
        </button>
      </div>
    )
  }
  if (deck === 'auto') {
    return (
      <section className="p2c-gen p2c-gen-callout">
        <span className="p2c-gen-icon" aria-hidden="true"><CardIcon size={14} /></span>
        <div className="p2c-gen-text">
          <span className="p2c-gen-title">
            这章还是速读卡 · <span className="p2c-gen-sub-inline">用当前模型生成 4–8 张问答精读卡</span>
          </span>
        </div>
        <button type="button" className="p2c-btn p2c-btn-primary" onClick={onStart}>
          生成精读卡
        </button>
      </section>
    )
  }
  return null
}
