/**
 * In-memory `Api` for the preview harness. Production uses `src/client/api.ts`.
 *
 * Generation is a real background job in the mock: start returns immediately,
 * a timer finishes it after ~3.2 s, and chapter switches mid-job keep it alive.
 * The confirm → progress → success path (and its cancel/error variants) is
 * exercised through the real Reader. `generation: 'error'` simulates a failure.
 */
import type { Api } from '../src/client/api.ts'
import type {
  BookDetail,
  BookNotes,
  BookSummary,
  DayStats,
  GenerationJob,
  NoteAttempt,
  NoteEvaluation,
  StatsDeltaRequest,
  StatsBookRef,
  StudyStats,
} from '../src/shared/types.ts'
import {
  buildDayWindow,
  computeStreak,
  dayKeyOf,
  summarizeDays,
} from '../src/shared/stats.ts'
import {
  CLOUD_BOOK,
  GENERATED_CARDS,
  GREENHOUSE_BOOK,
  MOCK_BOOKS,
  previewStatsSeed,
  summaryOf,
} from './fixtures.ts'

export type MockMode = 'ready' | 'empty' | 'loading' | 'error'
export type MockGeneration = 'ok' | 'error'
export type MockStats = 'ok' | 'error'

/** Preview-only breadcrumbs so verify.mjs can assert the request contract. */
declare global {
  interface Window {
    __p2cGenerateCalls?: number
    __p2cLastGenerate?: unknown
    __p2cLastEvaluate?: unknown
    /** Last `addStats` delta, so the checks can assert what was submitted. */
    __p2cLastStats?: unknown
  }
}

export interface MockOptions {
  generation?: MockGeneration
  /**
   * `'error'` fails the *first* stats read and the first stats write, then
   * serves normally: the inline error has a real recovery path to retry into.
   */
  stats?: MockStats
}

/** Assemble the public `StudyStats` view the same way the host store does. */
function statsView(buckets: Map<string, DayStats>, windowDays: number, today: string): StudyStats {
  const size = Math.min(366, Math.max(1, Math.trunc(Number.isFinite(windowDays) ? windowDays : 30)))
  const record: Record<string, DayStats> = {}
  for (const [key, day] of buckets) record[key] = day
  const days = buildDayWindow(record, size, today)
  const last = days[days.length - 1]
  return {
    days,
    windowDays: size,
    today: last ?? { day: today, readingSeconds: 0, cards: 0, books: [] },
    totals: summarizeDays(days),
    streak: computeStreak(record, today),
  }
}

function mergeStats(
  buckets: Map<string, DayStats>,
  delta: StatsDeltaRequest,
): void {
  const current = buckets.get(delta.day) ?? { day: delta.day, readingSeconds: 0, cards: 0, books: [] }
  const books = new Map<string, StatsBookRef>()
  for (const book of current.books) books.set(book.id, book)
  for (const book of delta.books ?? []) books.set(book.id, book)
  buckets.set(delta.day, {
    day: delta.day,
    readingSeconds: current.readingSeconds + (delta.seconds ?? 0),
    cards: current.cards + (delta.cards ?? 0),
    books: [...books.values()],
  })
}

function aborted(): DOMException {
  return new DOMException('Aborted', 'AbortError')
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(aborted())
      return
    }
    const onAbort = (): void => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(aborted())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function pending(signal?: AbortSignal): Promise<BookSummary[]> {
  return new Promise((_resolve, reject) => {
    if (signal?.aborted === true) {
      reject(aborted())
      return
    }
    signal?.addEventListener('abort', () => { reject(aborted()) }, { once: true })
  })
}

export function createMockApi(mode: MockMode, options: MockOptions = {}): Api {
  let books: BookSummary[] = MOCK_BOOKS.map(book => ({ ...book }))
  const details = new Map<string, BookDetail>([
    [GREENHOUSE_BOOK.id, GREENHOUSE_BOOK],
    [CLOUD_BOOK.id, CLOUD_BOOK],
  ])
  let imported = 0
  let jobSeq = 0
  let noteSeq = 0
  const jobs: GenerationJob[] = []
  const notes = new Map<string, BookNotes>()
  // Seed the in-memory aggregates from the deterministic fixtures so the shelf
  // scenario always shows a populated board, including an active today.
  const statsDays = new Map<string, DayStats>(
    previewStatsSeed().map(day => [day.day, day]),
  )
  // The error scenario fails once per surface, then recovers so "重试" works.
  let statsReadFailures = options.stats === 'error' ? 1 : 0
  let statsWriteFailures = options.stats === 'error' ? 1 : 0

  const bookNotes = (bookId: string): BookNotes => {
    const existing = notes.get(bookId)
    if (existing !== undefined) return existing
    const created: BookNotes = { bookId, cards: {} }
    notes.set(bookId, created)
    return created
  }

  const noteKey = (chapterIndex: number, cardId: string): string => `${chapterIndex}:${cardId}`

  const snapshot = (job: GenerationJob): GenerationJob => {
    const started = Date.parse(job.startedAt)
    const finished = job.finishedAt === undefined ? undefined : Date.parse(job.finishedAt)
    return {
      ...job,
      elapsedMs: Math.max(0, (finished ?? Date.now()) - started),
    }
  }

  const sortedJobs = (): GenerationJob[] => (
    jobs
      .map(snapshot)
      .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt))
  )

  return {
    async translateSelection(text, _sessionId, signal) {
      await delay(300, signal)
      return `预览译文 · ${text}`
    },

    async listBooks(signal) {
      if (mode === 'loading') return pending(signal)
      await delay(240, signal)
      if (mode === 'error') throw new Error('无法连接本地解析服务（预览模拟错误）')
      if (mode === 'empty') return []
      return books
    },

    async importPdf(file, signal) {
      await delay(1_100, signal)
      imported += 1
      const title = file.name.replace(/\.pdf$/i, '') || '未命名 PDF'
      const book: BookDetail = {
        ...summaryOf(GREENHOUSE_BOOK),
        id: `book-imported-${imported}`,
        title,
        importedAt: new Date().toISOString(),
        bytes: file.size,
        pageCount: 3,
        chapterCount: 1,
        cardCount: 1,
        chapters: [{
          index: 1,
          num: null,
          title: '新导入的章节',
          startPage: 1,
          endPage: 3,
          wordCount: 820,
          blocks: [
            { kind: 'heading', level: 1, page: 1, text: '新导入的章节' },
            {
              kind: 'para',
              page: 1,
              text: '这是预览里的模拟解析结果。真实的拆章与卡片由本机 PDF 解析器完成，不会把文件上传到外部服务。',
            },
          ],
          cards: [{
            id: `imported-${imported}-1`,
            section: '预览',
            front: '新导入的书会长什么样？',
            back: '导入完成后自动打开这本书，并沿用同一套卡片 / 原文阅读界面。',
            excerpt: '导入完成后自动打开新书。',
            page: 1,
            pages: [1],
            kind: 'takeaway',
            origin: 'auto',
          }],
        }],
      }
      details.set(book.id, book)
      books = [summaryOf(book), ...books]
      return summaryOf(book)
    },

    async getBook(id, signal) {
      await delay(160, signal)
      const book = details.get(id)
      if (book === undefined) throw new Error(`找不到图书 ${id}`)
      return book
    },

    async deleteBook(id, signal) {
      await delay(140, signal)
      books = books.filter(book => book.id !== id)
      details.delete(id)
      notes.delete(id)
    },

    async getNotes(bookId, signal) {
      await delay(40, signal)
      return structuredClone(bookNotes(bookId))
    },

    async getStats(windowDays = 30, signal) {
      await delay(160, signal)
      if (statsReadFailures > 0) {
        statsReadFailures -= 1
        throw new Error('统计暂时读取失败（预览模拟错误）')
      }
      return statsView(statsDays, windowDays, dayKeyOf(new Date()))
    },

    async addStats(delta, signal) {
      if (typeof window !== 'undefined') window.__p2cLastStats = delta
      await delay(120, signal)
      if (statsWriteFailures > 0) {
        statsWriteFailures -= 1
        throw new Error('统计暂时没能保存（预览模拟错误）')
      }
      mergeStats(statsDays, delta)
      return statsView(statsDays, 30, dayKeyOf(new Date()))
    },

    async appendNote(request, signal) {
      await delay(60, signal)
      const answer = request.answer.trim()
      if (answer.length < 10) throw new Error('至少写 10 个字，AI 才能判断你的理解。')
      const book = bookNotes(request.bookId)
      const key = noteKey(request.chapterIndex, request.cardId)
      const current = book.cards[key] ?? {
        chapterIndex: request.chapterIndex,
        cardId: request.cardId,
        attempts: [],
      }
      noteSeq += 1
      const attempt: NoteAttempt = {
        id: `preview-note-${noteSeq}`,
        answer,
        createdAt: new Date().toISOString(),
      }
      const next: BookNotes = {
        ...book,
        cards: { ...book.cards, [key]: { ...current, attempts: [...current.attempts, attempt] } },
      }
      notes.set(request.bookId, next)
      return { notes: structuredClone(next), attempt: structuredClone(attempt) }
    },

    async evaluateNote(request, signal) {
      if (typeof window !== 'undefined') window.__p2cLastEvaluate = request
      await delay(750, signal)
      const book = bookNotes(request.bookId)
      const key = noteKey(request.chapterIndex, request.cardId)
      const card = book.cards[key]
      const attempt = card?.attempts.find(entry => entry.id === request.attemptId)
      if (card === undefined || attempt === undefined) throw new Error('这一遍记录不存在。')
      const evaluation: NoteEvaluation = {
        verdict: 'partial',
        score: 72,
        summary: '你抓住了缺测会影响图表这一点。日志还需要保留缺测的时段，方便值班人员复查。',
        strengths: ['区分了仪表未连接与仪表有读数两种状态。'],
        deviations: [{
          claim: '仪表断开时可以把读数写成零',
          correction: '断开时保留空值和时间。只有仪表确实测到零时才记零。',
          source: '§4.1 · p.8',
        }],
        missing: ['说明恢复后的第一条实测值该怎样记入曲线。'],
        suggestion: '下一次可以分别说出断开期间和仪表恢复后该如何记录。',
        model: 'preview/deepseek-chat',
        evaluatedAt: new Date().toISOString(),
      }
      const updated: NoteAttempt = { ...attempt, evaluation }
      const next: BookNotes = {
        ...book,
        cards: {
          ...book.cards,
          [key]: { ...card, attempts: card.attempts.map(entry => (entry.id === attempt.id ? updated : entry)) },
        },
      }
      notes.set(request.bookId, next)
      return { notes: structuredClone(next), attempt: structuredClone(updated) }
    },

    async startGeneration(request, signal) {
      if (typeof window !== 'undefined') {
        window.__p2cGenerateCalls = (window.__p2cGenerateCalls ?? 0) + 1
        window.__p2cLastGenerate = request
      }
      await delay(80, signal)
      const book = details.get(request.bookId)
      if (book === undefined) throw new Error(`找不到图书 ${request.bookId}`)
      const chapter = book.chapters[request.chapterIndex]
      if (chapter === undefined) throw new Error(`找不到第 ${request.chapterIndex + 1} 章`)

      jobSeq += 1
      const job: GenerationJob = {
        id: `preview-job-${jobSeq}`,
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: request.chapterIndex,
        chapterNum: chapter.num,
        chapterTitle: chapter.title,
        status: 'running',
        startedAt: new Date().toISOString(),
        elapsedMs: 0,
        cancelling: false,
      }
      jobs.push(job)

      const finish = (): void => {
        if (job.status !== 'running' || job.cancelling) return
        const elapsed = Date.now() - Date.parse(job.startedAt)
        job.finishedAt = new Date().toISOString()
        if (options.generation === 'error') {
          job.status = 'error'
          job.error = {
            code: 'llm-failed',
            message: '模型暂时不可用（预览模拟错误）',
            status: 502,
          }
          return
        }

        const cards = GENERATED_CARDS.map(card => ({ ...card, model: 'deepseek-chat', generatedAt: job.finishedAt }))
        const chapters = book.chapters.map((candidate, index) => (
          index === request.chapterIndex ? { ...candidate, cards } : candidate
        ))
        const cardCount = chapters.reduce((total, item) => total + item.cards.length, 0)
        const updated: BookDetail = { ...book, chapters, cardCount }
        details.set(book.id, updated)
        books = books.map(summary => (
          summary.id === book.id ? { ...summary, cardCount } : summary
        ))

        const inputChars = chapter.blocks.reduce((total, block) => total + block.text.length, 0)
        job.status = 'success'
        job.chapterCardCount = cards.length
        job.bookCardCount = cardCount
        job.meta = {
          provider: 'deepseek',
          model: 'deepseek-chat',
          elapsedMs: elapsed,
          inputChars,
          truncated: false,
          repaired: true,
          dropped: 0,
          warnings: ['1 张卡片的标签已修正'],
          usage: {
            inputTokens: Math.round(inputChars / 2),
            outputTokens: 2_400,
            totalTokens: Math.round(inputChars / 2) + 2_400,
          },
        }
      }

      window.setTimeout(finish, options.generation === 'error' ? 1_800 : 3_200)
      return snapshot(job)
    },

    async listGenerationJobs(signal) {
      await delay(30, signal)
      return sortedJobs()
    },

    async cancelGeneration(jobId, signal) {
      await delay(30, signal)
      const job = jobs.find(candidate => candidate.id === jobId)
      if (job === undefined) throw new Error(`找不到生成任务 ${jobId}`)
      if (job.status === 'running' && !job.cancelling) {
        job.cancelling = true
        window.setTimeout(() => {
          if (job.status !== 'running') return
          job.status = 'cancelled'
          job.cancelling = false
          job.finishedAt = new Date().toISOString()
        }, 120)
      }
      return snapshot(job)
    },
  }
}
