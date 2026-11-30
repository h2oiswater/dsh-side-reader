/**
 * Preview harness entry. Renders the real `BookshelfBody` against an in-memory
 * mock API inside a 430px-wide DSH-like right column, with a state selector for
 * screenshots. No DSH app code is involved.
 */
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BookshelfBody } from '../src/client/components/BookshelfBody.tsx'
import { PROGRESS_STORAGE_KEY } from '../src/client/progress.ts'
import type { ReadingProgress } from '../src/shared/types.ts'
import { GREENHOUSE_BOOK } from './fixtures.ts'
import { createMockApi, type MockGeneration, type MockMode, type MockStats } from './mock-api.ts'

type Scenario = 'shelf' | 'cards' | 'rich' | 'auto' | 'original' | 'empty' | 'loading' | 'error' | 'generate-error' | 'stats-error'

const SCENARIOS: ReadonlyArray<{ id: Scenario; label: string }> = [
  { id: 'shelf', label: '书架 · 已导入' },
  { id: 'cards', label: '速读卡阅读' },
  { id: 'rich', label: '问答精读卡' },
  { id: 'auto', label: '可生成速读章' },
  { id: 'original', label: '原文阅读' },
  { id: 'empty', label: '空书架' },
  { id: 'loading', label: '加载中' },
  { id: 'error', label: '读取失败' },
  { id: 'stats-error', label: '统计读取失败' },
  { id: 'generate-error', label: '生成失败' },
]

function progressRecord(chapterIndex: number, cardIndex: number, mode: 'cards' | 'original'): ReadingProgress {
  return {
    bookId: GREENHOUSE_BOOK.id,
    chapterIndex,
    cardIndex,
    mode,
    updatedAt: new Date().toISOString(),
  }
}

/** Which chapter/card each scenario opens (zero-based chapter positions). */
function seededPosition(scenario: Scenario): { chapterIndex: number; cardIndex: number; mode: 'cards' | 'original' } | null {
  switch (scenario) {
    case 'cards': return { chapterIndex: 0, cardIndex: 1, mode: 'cards' }
    case 'rich': return { chapterIndex: 3, cardIndex: 0, mode: 'cards' }
    case 'auto':
    case 'generate-error': return { chapterIndex: 1, cardIndex: 0, mode: 'cards' }
    case 'original': return { chapterIndex: 0, cardIndex: 0, mode: 'original' }
    default: return null
  }
}

/** Seed localStorage before the body mounts so the real resume path is exercised. */
function seedScenario(scenario: Scenario): void {
  try {
    const position = seededPosition(scenario)
    if (position !== null) {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({
        lastBookId: GREENHOUSE_BOOK.id,
        books: {
          [GREENHOUSE_BOOK.id]: progressRecord(position.chapterIndex, position.cardIndex, position.mode),
        },
      }))
      return
    }
    if (scenario === 'shelf') {
      // Progress on the shelf's first book, but no last-opened book: the shelf
      // stays visible and still shows a progress bar.
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({
        books: { [GREENHOUSE_BOOK.id]: progressRecord(0, 1, 'cards') },
      }))
      return
    }
    localStorage.removeItem(PROGRESS_STORAGE_KEY)
  } catch {
    // Preview still works with storage unavailable.
  }
}

seedScenario('shelf')

function mockMode(scenario: Scenario): MockMode {
  if (scenario === 'empty' || scenario === 'loading' || scenario === 'error') return scenario
  return 'ready'
}

function generationMode(scenario: Scenario): MockGeneration {
  return scenario === 'generate-error' ? 'error' : 'ok'
}

function statsMode(scenario: Scenario): MockStats {
  return scenario === 'stats-error' ? 'error' : 'ok'
}

function PreviewApp() {
  const [scenario, setScenario] = useState<Scenario>('shelf')
  const [revision, setRevision] = useState(0)
  const api = useMemo(
    () => createMockApi(mockMode(scenario), { generation: generationMode(scenario), stats: statsMode(scenario) }),
    [scenario],
  )

  const choose = (next: Scenario): void => {
    seedScenario(next)
    setScenario(next)
    setRevision(value => value + 1)
  }

  return (
    <>
      <div className="preview-bar">
        <span className="preview-brand">
          <span className="preview-dot" aria-hidden="true" />
          dsh side reader
          <span className="preview-sub">右侧栏预览 · 430px</span>
        </span>
        <label className="preview-control">
          <span>状态</span>
          <select
            className="preview-select"
            value={scenario}
            onChange={(event) => { choose(event.currentTarget.value as Scenario) }}
            aria-label="预览状态"
          >
            {SCENARIOS.map(item => (
              <option value={item.id} key={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
      </div>
      <main className="preview-desk">
        <div className="preview-panel">
          <BookshelfBody
            key={`${scenario}-${revision}`}
            api={api}
            sessionId="preview-session"
          />
        </div>
      </main>
    </>
  )
}

const container = document.getElementById('root')
if (container === null) throw new Error('preview: #root is missing')
createRoot(container).render(<PreviewApp />)
