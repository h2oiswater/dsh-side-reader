/**
 * Per-card notes in `localStorage` under `pdf2card.notes.v1`.
 *
 * One flat map keyed `${bookId}:${chapterIndex}:${cardId}` so a note survives
 * card/chapter switches and page reloads. Reads are defensive: a corrupt or
 * hand-edited value degrades to "no notes" instead of breaking the reader, and
 * a write failure (private mode, quota) only loses the keystroke that caused it.
 */
import type { NotesState } from '../shared/types.ts'

export const NOTES_STORAGE_KEY = 'pdf2card.notes.v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Stable key for one card in one chapter of one book. */
export function noteKey(bookId: string, chapterIndex: number, cardId: string): string {
  return `${bookId}:${chapterIndex}:${cardId}`
}

function readNotesState(): NotesState {
  try {
    if (typeof localStorage === 'undefined') return { notes: {} }
    const raw = localStorage.getItem(NOTES_STORAGE_KEY)
    if (raw === null || raw.trim() === '') return { notes: {} }
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || !isRecord(value.notes)) return { notes: {} }
    const notes: Record<string, string> = {}
    for (const [key, note] of Object.entries(value.notes)) {
      if (typeof note === 'string') notes[key] = note
    }
    return { notes }
  } catch {
    return { notes: {} }
  }
}

/** The saved note for one card, or an empty string. */
export function readNote(key: string): string {
  return readNotesState().notes[key] ?? ''
}

/** Persist one card's note; an empty value removes the key. */
export function saveNote(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return
  const state = readNotesState()
  if (value.trim() === '') delete state.notes[key]
  else state.notes[key] = value
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage can be full or disabled; the textarea still holds the text.
  }
}
