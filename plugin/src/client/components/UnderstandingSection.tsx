/**
 * "用自己的话说一遍" + AI review, shared by rich and auto cards.
 *
 * The textarea draft stays in localStorage; submitting appends the round to the
 * host first, then asks the host model to review it against the original pages.
 * Every round stays visible, newest first, so the learner can read feedback and
 * write a second version.
 */
import { useState } from 'react'
import type { NoteAttempt, NoteEvaluation } from '../../shared/types.ts'
import type { Api } from '../api.ts'
import { noteKey, readNote, saveNote } from '../notes.ts'
import { MIN_ATTEMPT_CHARS, useCardNotes } from '../useCardNotes.ts'

export interface UnderstandingSectionProps {
  api: Api
  bookId: string
  chapterIndex: number
  cardId: string
  /** The recall question shown above the textarea. */
  prompt: string
  sessionId?: string
}

const VERDICT_LABEL: Record<NoteEvaluation['verdict'], string> = {
  accurate: '理解准确',
  partial: '部分准确',
  off: '理解有偏差',
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function EvaluationView({ evaluation }: { evaluation: NoteEvaluation }) {
  return (
    <div className={`p2c-eval is-${evaluation.verdict}`}>
      <p className="p2c-eval-summary">{evaluation.summary}</p>
      {evaluation.strengths.length > 0 && (
        <section className="p2c-eval-section">
          <h5 className="p2c-eval-heading">说对的地方</h5>
          <ul className="p2c-eval-list">
            {evaluation.strengths.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </section>
      )}
      {evaluation.deviations.length > 0 && (
        <section className="p2c-eval-section">
          <h5 className="p2c-eval-heading">偏差与更正</h5>
          <ul className="p2c-eval-deviations">
            {evaluation.deviations.map((item, index) => (
              <li key={index}>
                <p className="p2c-eval-claim">{item.claim}</p>
                <p className="p2c-eval-correction">{item.correction}</p>
                {item.source !== undefined && <cite className="p2c-eval-source">{item.source}</cite>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {evaluation.missing.length > 0 && (
        <section className="p2c-eval-section">
          <h5 className="p2c-eval-heading">漏掉的关键点</h5>
          <ul className="p2c-eval-list">
            {evaluation.missing.map((item, index) => <li key={index}>{item}</li>)}
          </ul>
        </section>
      )}
      <p className="p2c-eval-suggestion"><strong>下一次：</strong>{evaluation.suggestion}</p>
      <p className="p2c-eval-meta">
        {VERDICT_LABEL[evaluation.verdict]} · {evaluation.score} 分 · {evaluation.model} · {formatWhen(evaluation.evaluatedAt)}
      </p>
    </div>
  )
}

function AttemptView({
  attempt,
  round,
  evaluating,
  busy,
  onRetry,
}: {
  attempt: NoteAttempt
  round: number
  evaluating: boolean
  busy: boolean
  onRetry: () => void
}) {
  return (
    <li className="p2c-note-attempt">
      <div className="p2c-note-attempt-head">
        <span className="p2c-note-round">第 {round} 次</span>
        <span className={`p2c-verdict is-${attempt.evaluation?.verdict ?? 'pending'}`}>
          {attempt.evaluation === undefined
            ? evaluating ? '评估中…' : '未评估'
            : VERDICT_LABEL[attempt.evaluation.verdict]}
        </span>
        <time className="p2c-note-time" dateTime={attempt.createdAt}>{formatWhen(attempt.createdAt)}</time>
      </div>
      <p className="p2c-note-answer">{attempt.answer}</p>
      {attempt.evaluation !== undefined ? (
        <EvaluationView evaluation={attempt.evaluation} />
      ) : (
        <div className="p2c-note-pending">
          <span>{evaluating ? 'AI 正在对照原文评估…' : '这一遍还没有 AI 评价。'}</span>
          {!evaluating && (
            <button type="button" className="p2c-text-btn" onClick={onRetry} disabled={busy}>
              请 AI 评估
            </button>
          )}
        </div>
      )}
    </li>
  )
}

export function UnderstandingSection({
  api,
  bookId,
  chapterIndex,
  cardId,
  prompt,
  sessionId,
}: UnderstandingSectionProps) {
  const key = noteKey(bookId, chapterIndex, cardId)
  const [note, setNote] = useState<string>(() => readNote(key))
  const notes = useCardNotes({
    api,
    bookId,
    chapterIndex,
    cardId,
    ...(sessionId === undefined ? {} : { sessionId }),
  })
  const nextRound = notes.attempts.length + 1
  const canSubmit = note.trim().length >= MIN_ATTEMPT_CHARS && !notes.busy && notes.evaluatingId === null

  const updateNote = (value: string): void => {
    setNote(value)
    saveNote(key, value)
  }

  const submit = async (): Promise<void> => {
    const saved = await notes.submit(note)
    if (saved !== null) updateNote('')
  }

  return (
    <div className="p2c-understanding">
      <p className="p2c-recall-prompt">{prompt}</p>
      <label className="p2c-note-label">
        我的理解 · 第 {nextRound} 遍
        <textarea
          className="p2c-note-input"
          value={note}
          onChange={(event) => { updateNote(event.currentTarget.value) }}
          placeholder="先别看上面的参考，用自己的话写一遍；提交后会对照原文评估。"
          rows={4}
          spellCheck={false}
          disabled={notes.busy}
        />
      </label>
      <div className="p2c-note-meta">
        <span>{note.trim().length} 字{note.trim().length > 0 && note.trim().length < MIN_ATTEMPT_CHARS ? `（至少 ${MIN_ATTEMPT_CHARS} 字）` : ''}</span>
        <span>提交会把这遍复述和本章相关原文发给当前模型</span>
      </div>
      <div className="p2c-note-actions">
        <button
          type="button"
          className="p2c-btn p2c-btn-primary p2c-note-submit"
          onClick={() => { void submit() }}
          disabled={!canSubmit}
        >
          {notes.evaluatingId !== null
            ? 'AI 正在评估…'
            : notes.busy
              ? '正在保存…'
              : `提交第 ${nextRound} 遍并请 AI 评估`}
        </button>
      </div>
      {notes.error !== null && (
        <div className="p2c-note-error" role="alert">
          <span>{notes.error}</span>
          <button type="button" className="p2c-text-btn" onClick={notes.dismissError}>知道了</button>
        </div>
      )}
      {notes.loading ? (
        <p className="p2c-note-empty">正在读取学习记录…</p>
      ) : notes.attempts.length === 0 ? (
        <p className="p2c-note-empty">
          还没有提交记录。写完第一遍并提交，AI 会对照原文指出哪里对了、哪里偏了。
        </p>
      ) : (
        <ol className="p2c-note-history">
          {[...notes.attempts].reverse().map((attempt, index) => (
            <AttemptView
              key={attempt.id}
              attempt={attempt}
              round={notes.attempts.length - index}
              evaluating={notes.evaluatingId === attempt.id}
              busy={notes.busy}
              onRetry={() => { void notes.retryEvaluation(attempt.id) }}
            />
          ))}
        </ol>
      )}
    </div>
  )
}
