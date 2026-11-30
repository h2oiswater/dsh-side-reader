/**
 * Host-backed study records for one visible card.
 *
 * The unsaved textarea draft stays in `localStorage` (notes.ts). On submit this
 * hook first appends the round to the host, then asks the host to review it, so
 * a model failure or a closed tab never loses what the learner wrote. Every
 * round is kept; the reader renders the newest first and can retry a review
 * whose model call failed.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookNotes, NoteAttempt, NoteAttemptResponse } from '../shared/types.ts'
import { errorMessage, isAbortError, type Api } from './api.ts'

export const MIN_ATTEMPT_CHARS = 10

export interface CardNotesOptions {
  api: Api
  bookId: string
  chapterIndex: number
  cardId: string
  /** Injected by the DSH tab body; the host uses it for the model route. */
  sessionId?: string
}

export interface CardNotes {
  attempts: NoteAttempt[]
  loading: boolean
  busy: boolean
  evaluatingId: string | null
  error: string | null
  /** Resolves to the saved attempt, or null when nothing was written. */
  submit: (answer: string) => Promise<NoteAttempt | null>
  retryEvaluation: (attemptId: string) => Promise<void>
  dismissError: () => void
}

function keyOf(chapterIndex: number, cardId: string): string {
  return `${chapterIndex}:${cardId}`
}

function attemptsOf(notes: BookNotes, chapterIndex: number, cardId: string): NoteAttempt[] {
  return notes.cards[keyOf(chapterIndex, cardId)]?.attempts ?? []
}

/** Ensure a just-saved attempt is visible even if the host response is stale. */
function mergeAttempt(attempts: NoteAttempt[], attempt: NoteAttempt): NoteAttempt[] {
  const index = attempts.findIndex(candidate => candidate.id === attempt.id)
  if (index === -1) return [...attempts, attempt]
  return attempts.map(candidate => (candidate.id === attempt.id ? attempt : candidate))
}

export function useCardNotes({
  api,
  bookId,
  chapterIndex,
  cardId,
  sessionId,
}: CardNotesOptions): CardNotes {
  const [attempts, setAttempts] = useState<NoteAttempt[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)
  const evaluation = useRef<AbortController | null>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      evaluation.current?.abort()
    }
  }, [])

  const key = keyOf(chapterIndex, cardId)
  useEffect(() => {
    const controller = new AbortController()
    setAttempts([])
    setLoading(true)
    setError(null)
    void api.getNotes(bookId, controller.signal).then((notes) => {
      if (controller.signal.aborted || !mounted.current) return
      setAttempts(attemptsOf(notes, chapterIndex, cardId))
    }).catch((failure: unknown) => {
      if (controller.signal.aborted || isAbortError(failure) || !mounted.current) return
      setError(`读取学习记录失败：${errorMessage(failure)}`)
    }).finally(() => {
      if (!controller.signal.aborted && mounted.current) setLoading(false)
    })
    return () => { controller.abort() }
  }, [api, bookId, chapterIndex, cardId, key])

  const apply = useCallback((response: NoteAttemptResponse): void => {
    if (!mounted.current) return
    setAttempts(current => {
      const server = attemptsOf(response.notes, chapterIndex, cardId)
      return server.length > 0 ? server : mergeAttempt(current, response.attempt)
    })
  }, [chapterIndex, cardId])

  const evaluate = useCallback(async (attempt: NoteAttempt): Promise<void> => {
    evaluation.current?.abort()
    const controller = new AbortController()
    evaluation.current = controller
    setEvaluatingId(attempt.id)
    setError(null)
    try {
      const response = await api.evaluateNote({
        bookId,
        chapterIndex,
        cardId,
        attemptId: attempt.id,
        ...(sessionId === undefined || sessionId === '' ? {} : { sessionId }),
      }, controller.signal)
      apply(response)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (!isAbortError(failure) && mounted.current) {
        setError(`这一遍已保存，但 AI 评估失败：${errorMessage(failure)}`)
      }
    } finally {
      if (mounted.current) setEvaluatingId(null)
    }
  }, [api, apply, bookId, cardId, chapterIndex, sessionId])

  const submit = useCallback(async (answer: string): Promise<NoteAttempt | null> => {
    const text = answer.trim()
    if (text.length < MIN_ATTEMPT_CHARS) {
      setError(`至少写 ${MIN_ATTEMPT_CHARS} 个字，AI 才能判断你的理解。`)
      return null
    }
    setBusy(true)
    setError(null)
    try {
      const response = await api.appendNote({ bookId, chapterIndex, cardId, answer: text })
      apply(response)
      await evaluate(response.attempt)
      return response.attempt
    } catch (failure) {
      if (mounted.current) setError(`保存失败：${errorMessage(failure)}`)
      return null
    } finally {
      if (mounted.current) setBusy(false)
    }
  }, [api, apply, bookId, cardId, chapterIndex, evaluate])

  const retryEvaluation = useCallback(async (attemptId: string): Promise<void> => {
    const attempt = attempts.find(candidate => candidate.id === attemptId)
    if (attempt === undefined || busy || evaluatingId !== null) return
    setBusy(true)
    try {
      await evaluate(attempt)
    } finally {
      if (mounted.current) setBusy(false)
    }
  }, [attempts, busy, evaluatingId, evaluate])

  return {
    attempts,
    loading,
    busy,
    evaluatingId,
    error,
    submit,
    retryEvaluation,
    dismissError: () => { setError(null) },
  }
}
