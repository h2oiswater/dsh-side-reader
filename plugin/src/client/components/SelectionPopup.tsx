import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { selection as labels } from '../../../locale/zh.json'
import { errorMessage, type Api } from '../api.ts'
import type { ReadingQuote } from '../contract.ts'

export type AskSelection = (quote: ReadingQuote) => Promise<void>

interface Props {
  readerRef: RefObject<HTMLDivElement>
  scrollRef: RefObject<HTMLDivElement>
  api: Api
  sessionId: string | undefined
  title: string
  detail: string
  onAskSelection: AskSelection | undefined
}

interface Excerpt {
  text: string
  range: Range
}

type Result = { kind: 'translating' | 'opening' } | { kind: 'translation' | 'error'; text: string }

const READING_TEXT = '.p2c-paper-card, .p2c-original'
const CONTROL = 'button, input, textarea, select, [contenteditable]'

function readingSurface(node: Node): Element | null {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest(CONTROL) ? null : element?.closest(READING_TEXT) ?? null
}

export function SelectionPopup({ readerRef, scrollRef, api, sessionId, title, detail, onAskSelection }: Props) {
  const popupRef = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const selected = useRef<Excerpt | null>(null)
  const [excerpt, setExcerpt] = useState<Excerpt | null>(null)
  const [result, setResult] = useState<Result | null>(null)

  const changeSelection = (next: Excerpt | null): void => {
    if (selected.current === next) return
    selected.current = next
    request.current?.abort()
    request.current = null
    setExcerpt(next)
    setResult(null)
  }

  useEffect(() => {
    const scroll = scrollRef.current
    if (scroll === null) return
    const doc = scroll.ownerDocument
    let frame = 0
    let dragging = false

    const readSelection = (): void => {
      const selection = doc.getSelection()
      if (selection?.anchorNode && popupRef.current?.contains(selection.anchorNode)) return
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        if (!popupRef.current?.contains(doc.activeElement)) changeSelection(null)
        return
      }
      const range = selection.getRangeAt(0)
      const surface = readingSurface(range.startContainer)
      if (surface === null || !scroll.contains(surface) || readingSurface(range.endContainer) !== surface) {
        changeSelection(null)
        return
      }
      const text = selection.toString().trim()
      if (text === '') {
        changeSelection(null)
        return
      }
      const previous = selected.current
      if (previous?.text === text && previous.range.compareBoundaryPoints(Range.START_TO_START, range) === 0
        && previous.range.compareBoundaryPoints(Range.END_TO_END, range) === 0) return
      changeSelection({ text, range: range.cloneRange() })
    }
    const schedule = (): void => {
      cancelAnimationFrame(frame)
      if (!dragging) frame = requestAnimationFrame(readSelection)
    }
    const pointerDown = (event: PointerEvent): void => {
      if (!(event.target instanceof Node) || popupRef.current?.contains(event.target)) return
      dragging = event.pointerType === 'mouse' && event.button === 0 && scroll.contains(event.target)
      if (!event.shiftKey) changeSelection(null)
    }
    const pointerEnd = (): void => {
      if (!dragging) return
      dragging = false
      schedule()
    }
    const keyDown = (event: KeyboardEvent): void => {
      if (selected.current === null) return
      if (event.key === 'Tab' && !event.shiftKey && scroll.contains(doc.activeElement)
        && popupRef.current?.style.visibility === 'visible') {
        event.preventDefault()
        popupRef.current.querySelector('button')?.focus({ preventScroll: true })
        return
      }
      if (event.key !== 'Escape') return
      cancelAnimationFrame(frame)
      if (popupRef.current?.contains(doc.activeElement)) scroll.focus({ preventScroll: true })
      changeSelection(null)
    }

    doc.addEventListener('selectionchange', schedule)
    doc.addEventListener('pointerdown', pointerDown, true)
    doc.addEventListener('pointerup', pointerEnd, true)
    doc.addEventListener('pointercancel', pointerEnd, true)
    doc.addEventListener('keydown', keyDown, true)
    return () => {
      cancelAnimationFrame(frame)
      request.current?.abort()
      doc.removeEventListener('selectionchange', schedule)
      doc.removeEventListener('pointerdown', pointerDown, true)
      doc.removeEventListener('pointerup', pointerEnd, true)
      doc.removeEventListener('pointercancel', pointerEnd, true)
      doc.removeEventListener('keydown', keyDown, true)
    }
  }, [scrollRef])

  useLayoutEffect(() => {
    const reader = readerRef.current
    const scroll = scrollRef.current
    const popup = popupRef.current
    if (reader === null || scroll === null || popup === null || excerpt === null) return

    const chapterbar = scroll.querySelector('.p2c-chapterbar')
    const position = (): void => {
      const viewport = scroll.getBoundingClientRect()
      const bottom = Math.min(viewport.bottom, chapterbar?.getBoundingClientRect().top ?? viewport.bottom)
      const origin = reader.getBoundingClientRect()
      const rect = Array.from(excerpt.range.getClientRects()).reverse().find(rect => (
        rect.width > 0 && rect.bottom > viewport.top && rect.top < bottom
        && rect.right > viewport.left && rect.left < viewport.right
      ))
      popup.style.visibility = rect === undefined ? 'hidden' : 'visible'
      if (rect === undefined) return
      const gap = 6
      popup.style.maxHeight = `${Math.min(280, Math.max(0, bottom - viewport.top - 2 * gap))}px`
      const x = (rect.left + rect.right - popup.offsetWidth) / 2
      const below = rect.bottom + gap
      const above = rect.top - gap - popup.offsetHeight
      const y = below + popup.offsetHeight <= bottom - gap ? below : above
      popup.style.left = `${Math.max(viewport.left + gap, Math.min(x, viewport.right - popup.offsetWidth - gap)) - origin.left}px`
      popup.style.top = `${Math.max(viewport.top + gap, Math.min(y, bottom - popup.offsetHeight - gap)) - origin.top}px`
    }
    position()
    scroll.addEventListener('scroll', position, { passive: true })
    const resize = new ResizeObserver(position)
    resize.observe(reader)
    resize.observe(scroll)
    resize.observe(popup)
    return () => {
      scroll.removeEventListener('scroll', position)
      resize.disconnect()
    }
  }, [excerpt, readerRef, scrollRef])

  if (excerpt === null) return null
  const busy = result?.kind === 'translating' || result?.kind === 'opening'
  const statusText = result?.kind === 'translating' ? labels.translating
    : result?.kind === 'opening' ? labels.opening
    : result?.kind === 'translation' ? result.text : undefined

  const run = async (action: 'translate' | 'ask'): Promise<void> => {
    if (request.current !== null) return
    const controller = new AbortController()
    request.current = controller
    setResult({ kind: action === 'translate' ? 'translating' : 'opening' })
    try {
      if (action === 'translate') {
        const translation = await api.translateSelection(excerpt.text, sessionId, controller.signal)
        if (!controller.signal.aborted) setResult({ kind: 'translation', text: translation })
      } else if (onAskSelection !== undefined) {
        await onAskSelection({ text: excerpt.text, title, detail })
        if (!controller.signal.aborted) changeSelection(null)
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const label = action === 'translate' ? labels.translationFailed : labels.openFailed
        setResult({ kind: 'error', text: `${label}：${errorMessage(error)}` })
      }
    } finally {
      if (request.current === controller) request.current = null
    }
  }

  return (
    <div className="p2c-selection-popup" ref={popupRef} role="group" aria-label={labels.actions}>
      <div className="p2c-selection-actions">
        <button type="button" className="p2c-btn" aria-disabled={busy || result?.kind === 'translation'}
          onMouseDown={event => event.preventDefault()}
          onClick={() => { if (result?.kind !== 'translation') void run('translate') }}>
          {labels.translate}
        </button>
        {onAskSelection !== undefined && (
          <button type="button" className="p2c-btn" aria-disabled={busy} title={labels.askHint}
            onMouseDown={event => event.preventDefault()}
            onClick={() => { void run('ask') }}>
            {labels.ask}
          </button>
        )}
      </div>
      <div className="p2c-selection-result" role="status">{statusText}</div>
      {result?.kind === 'error' && <div className="p2c-selection-result" role="alert">{result.text}</div>}
    </div>
  )
}
