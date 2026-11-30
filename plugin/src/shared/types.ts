/**
 * Data contracted between the host parser/store and the right-sidebar reader.
 *
 * Everything here is JSON: the host writes it under $DSH_HOME/pdf2card and the
 * client reads it from the exact `/api/pdf2card/*` Fetch routes. Keep this file
 * free of runtime values that would drag in Node or browser globals.
 */

export const SCHEMA_VERSION = 2

/** How chapter boundaries were recovered from the PDF. */
export type DetectionMethod = 'outline' | 'font-size' | 'inline-regex' | 'fixed-pages'

/** How much the parser trusts its own chapter split. */
export type DetectionConfidence = 'high' | 'medium' | 'low'

/** The language the parser used for generated card copy. */
export type BookLanguage = 'zh' | 'en' | 'other'

/** Book metadata for the shelf; no chapter bodies. */
export interface BookSummary {
  id: string
  title: string
  author?: string
  pageCount: number
  chapterCount: number
  cardCount: number
  /** ISO-8601 timestamp. */
  importedAt: string
  /** Original PDF size in bytes. */
  bytes: number
  language: BookLanguage
  detection: DetectionInfo
}

/** Where the chapter split came from, and anything the reader should know. */
export interface DetectionInfo {
  method: DetectionMethod
  confidence: DetectionConfidence
  /** Human-readable caveats, already localized to the book's language. */
  warnings?: string[]
}

/** A full imported book, as served to the reader. */
export interface BookDetail extends BookSummary {
  chapters: Chapter[]
}

/** One chapter with both reading-pane blocks and generated cards. */
export interface Chapter {
  /** 1-based position in the book, independent of any printed chapter number. */
  index: number
  /** Printed chapter number when one was recovered. */
  num: number | null
  title: string
  startPage: number
  /** Inclusive. */
  endPage: number
  wordCount: number
  /** Original text in reading order, with page numbers preserved. */
  blocks: Block[]
  cards: Card[]
}

/** One original-text block in the reading pane. */
export interface Block {
  kind: 'heading' | 'para'
  /** 1-based PDF page. */
  page: number
  text: string
  /** 1 = chapter title, 2 = section heading. Only on heading blocks. */
  level?: 1 | 2
}

/** Where a card came from. `llm` cards were generated on demand from chapter text. */
export type CardOrigin = 'auto' | 'curated' | 'llm'

/** Editorial kind shown in a rich card's eyebrow. */
export type CardTag = '理解原理' | '应用判断' | '辨析概念' | '方法步骤' | '边界条件'

/** Shared shape of one code figure inside a rich card. */
export interface CodeFigure {
  caption: string
  language: string
  languages?: string[]
  /** Metadata line shown beside the figure, e.g. `Java · 原书代码 · p.85–86 · 逐字照录`. */
  sourceNote: string
  /** Exact code, newline-separated; one logical line per line. */
  code: string
  lineCount: number
}

/** The book's own code, with the provenance the reader can audit. */
export interface OfficialCode extends CodeFigure {
  /** Page label such as `p.35` or `p.85–86`. */
  page: string
  /** Every PDF page the block cites, ascending. */
  pages: number[]
  provenance: 'verbatim' | 'paraphrased'
  provenanceLabel: '逐字照录' | '据书中描述整理'
  /** Figure number when transcribed from a raster figure. */
  figure?: string
  sectionLabel?: string
  transcribedFrom?: 'text_layer' | 'figure_image'
  /** Note explaining what the figure shows. */
  note?: string
}

/** A distinct, self-contained example written for the card. */
export interface NewExample extends CodeFigure {
  /** Focus, e.g. `浅接口 vs 深接口`. */
  focus?: string
  /** Prose explanation shown under the code; required by the reference format. */
  prose: string
  /** Optional page label if the example cites a page. */
  page?: string
  pages?: number[]
  note?: string
}

/** The section/page coordinates a rich card points back to. */
export interface BackToBook {
  text: string
  sections: string[]
  sectionsLabel?: string
  pages: number[]
}

/**
 * The full, question-led card format proven in the ch04/ch10 decks. Rich cards
 * keep the same `Card` envelope so shelf/count/progress code stays unchanged;
 * the reader switches to this detail when it is present.
 */
export interface RichCard {
  /** Two-digit card number, unique within the chapter. */
  num: string
  /** Short sidebar navigation label. */
  nav: string
  tag: CardTag
  question: string
  /** 卡面 · 用自己的话说 */
  cardFace: string
  /** 展开 · 原书论证 */
  expansion: string
  /** 原书例子 */
  bookExample: string
  officialCode?: OfficialCode
  newExample?: NewExample
  /** 先自己说一遍 */
  recall: string
  backToBook: BackToBook
}

/** One study/reading card derived from a section of a chapter. */
export interface Card {
  id: string
  /** Section label, such as "4.4 Deep modules"; absent when none was detected. */
  section: string | null
  /** Card face: a question (curated/LLM decks) or a section title (auto takeaway). */
  front: string
  /** The key claim, quoted or lightly compressed from the section. */
  back: string
  /** Verbatim source excerpt shown under the claim. */
  excerpt: string
  /** Page the excerpt starts on. */
  page: number
  /** Every page the excerpt touches, ascending and deduplicated. */
  pages: number[]
  kind: 'takeaway' | 'qa' | 'cloze'
  origin: CardOrigin
  /** Present only on curated/LLM question cards. */
  rich?: RichCard
  /** Model route that generated an `llm` card, for auditability. */
  model?: string
  /** ISO-8601 timestamp for `llm` cards. */
  generatedAt?: string
}

/** `GET /api/pdf2card/books`. */
export interface BooksResponse {
  books: BookSummary[]
}

/** `GET /api/pdf2card/book?id=…`. */
export interface BookResponse {
  book: BookDetail
}

/** `GET /api/pdf2card/health`: liveness plus the host bundle version. */
export interface HealthResponse {
  ok: true
  books: number
  version?: string
}

/** `POST /api/pdf2card/import`. */
export interface ImportResponse {
  book: BookSummary
}

/** Any non-2xx response from this plugin's routes. */
export interface ApiError {
  error: {
    code: string
    message: string
  }
}

/** Reading progress persisted in browser localStorage. */
export interface ReadingProgress {
  bookId: string
  chapterIndex: number
  cardIndex: number
  mode: 'cards' | 'original'
  updatedAt: string
}

/** Shape stored in localStorage under `pdf2card.progress.v1`. */
export interface ProgressState {
  lastBookId?: string
  books: Record<string, ReadingProgress>
}

/** `POST /api/pdf2card/generate`: rewrite one chapter into rich question cards. */
export interface GenerateCardsRequest {
  bookId: string
  /** Zero-based chapter position in `BookDetail.chapters`. */
  chapterIndex: number
  /**
   * Chat Session id. Selects the Session's model route and is forwarded to the
   * provider adapter as transport metadata (OpenCode Go needs it for routing).
   */
  sessionId?: string
  /** Explicit route override (advanced); otherwise config/session/default wins. */
  provider?: string
  model?: string
  /** `zh` (default) writes Chinese card copy; `book` follows the source language. */
  language?: 'zh' | 'book'
}

/** Token accounting reported by the model adapter. */
export interface GenerationUsage {
  inputTokens: number
  outputTokens: number
  totalTokens?: number
}

/** What actually happened during one generation request. */
export interface GenerationMeta {
  provider: string
  model: string
  /** Which precedence step selected the route. */
  routeSource?: 'request' | 'config' | 'session' | 'default'
  elapsedMs: number
  inputChars: number
  /** True when the chapter prompt was capped before sending. */
  truncated: boolean
  /** True when one JSON-repair round was needed. */
  repaired: boolean
  /** Cards the validator rejected or trimmed. */
  dropped: number
  warnings: string[]
  usage?: GenerationUsage
}

/** Generator result held by the host while a background job runs. */
export interface GenerateCardsResponse {
  book: BookDetail
  meta: GenerationMeta
}

/** Lifecycle of one background card-generation job. */
export type GenerationJobStatus = 'running' | 'success' | 'error' | 'cancelled'

/** Failure attached to a finished job, with the route code kept for the UI. */
export interface GenerationJobError {
  code: string
  message: string
  status?: number
}

/**
 * A background generation job as seen by the task drawer. The heavy `book`
 * payload is deliberately not mirrored here: the client refetches the book
 * once when a job succeeds and uses the counts below for the shelf.
 */
export interface GenerationJob {
  id: string
  bookId: string
  bookTitle: string
  /** Zero-based chapter position in `BookDetail.chapters`. */
  chapterIndex: number
  chapterNum: number | null
  chapterTitle: string
  status: GenerationJobStatus
  /** ISO-8601 timestamps; `finishedAt` is absent while running. */
  startedAt: string
  finishedAt?: string
  elapsedMs: number
  /** True after a cancel request until the generator settles. */
  cancelling: boolean
  meta?: GenerationMeta
  error?: GenerationJobError
  /** Card count of the generated chapter, once the job succeeds. */
  chapterCardCount?: number
  /** Whole-book card count, so the shelf row can update without a refetch. */
  bookCardCount?: number
}

/** `POST /api/pdf2card/generate` and `/generate/cancel` response. */
export interface GenerationJobResponse {
  job: GenerationJob
}

/** `GET /api/pdf2card/generate/jobs` response. */
export interface GenerationJobsResponse {
  jobs: GenerationJob[]
}

/** Per-card notes persisted in browser localStorage under `pdf2card.notes.v1`. */
export type CardNotes = Record<string, string>

/** Shape stored in localStorage under `pdf2card.notes.v1`, keyed `bookId:chapterIndex:cardId`. */
export interface NotesState {
  notes: CardNotes
}

/** One concrete correction the learner's paraphrase needs. */
export interface NoteDeviation {
  /** What the learner said (or implied), quoted or closely paraphrased. */
  claim: string
  /** What the card/book actually says. */
  correction: string
  /** Page or section the correction comes from, when the model can cite one. */
  source?: string
}

/** Model review of one saved attempt. */
export interface NoteEvaluation {
  /** `accurate` well grounded, `partial` partly right, `off` a real misreading. */
  verdict: 'accurate' | 'partial' | 'off'
  /** 0–100 understanding score; see the prompt rubric. */
  score: number
  /** One or two sentences: the overall judgement. */
  summary: string
  /** Points the learner got right. */
  strengths: string[]
  /** Concrete misreadings, each paired with the correction. */
  deviations: NoteDeviation[]
  /** Important points the answer skipped. */
  missing: string[]
  /** What to try in the next attempt. */
  suggestion: string
  /** Provider/model that produced this review. */
  model: string
  /** ISO-8601 review time. */
  evaluatedAt: string
}

/** One saved "用自己的话说一遍" round. */
export interface NoteAttempt {
  id: string
  answer: string
  createdAt: string
  /** Absent until an evaluation succeeds; a saved attempt survives a model failure. */
  evaluation?: NoteEvaluation
}

/** All saved rounds for one card. */
export interface CardNoteRecord {
  chapterIndex: number
  cardId: string
  /** Oldest first; the reader shows the newest first. */
  attempts: NoteAttempt[]
}

/** `GET /api/pdf2card/notes`: host-persisted study records for one book. */
export interface BookNotes {
  bookId: string
  /** Keyed `${chapterIndex}:${cardId}`. */
  cards: Record<string, CardNoteRecord>
}

/** `POST /api/pdf2card/notes` appends one saved round. */
export interface AppendNoteRequest {
  bookId: string
  chapterIndex: number
  cardId: string
  answer: string
}

/** `POST /api/pdf2card/evaluate` reviews one already-saved round. */
export interface EvaluateNoteRequest {
  bookId: string
  chapterIndex: number
  cardId: string
  attemptId: string
  /** Chat Session id, used for the model route and provider routing metadata. */
  sessionId?: string
  /** Explicit route override (advanced); otherwise config/session/default wins. */
  provider?: string
  model?: string
}

/** `GET|POST /api/pdf2card/notes` and `POST /api/pdf2card/evaluate`. */
export interface NotesResponse {
  notes: BookNotes
}

/** Response after appending or evaluating one round. */
export interface NoteAttemptResponse {
  notes: BookNotes
  attempt: NoteAttempt
}

/** A book opened on one day, with the title snapshot from that moment. */
export interface StatsBookRef {
  id: string
  title: string
}

/** One day's aggregates; `day` is the browser-local calendar day `YYYY-MM-DD`. */
export interface DayStats {
  day: string
  readingSeconds: number
  cards: number
  books: StatsBookRef[]
}

/** Totals over the requested window, not the whole history. */
export interface StatsTotals {
  readingSeconds: number
  cards: number
  /** Distinct books seen anywhere in the window. */
  books: number
  /** Days with at least one reading second, new card, or opened book. */
  activeDays: number
}

/** `GET|POST /api/pdf2card/stats` response body. */
export interface StudyStats {
  /** Zero-filled from the window start through today; `days.length === windowDays`. */
  days: DayStats[]
  /** Actual window size (1–366); the same as `days.length`. */
  windowDays: number
  /** Today's bucket, always present (possibly all zeroes). */
  today: DayStats
  totals: StatsTotals
  /** Consecutive active days ending today; 0 when today has no activity. */
  streak: number
}

/** `GET|POST /api/pdf2card/stats` envelope. */
export interface StatsResponse {
  stats: StudyStats
}

/** `POST /api/pdf2card/stats`: one incremental submission. */
export interface StatsDeltaRequest {
  /** Browser-local calendar day; the host accepts its own today and the prior 2 days. */
  day: string
  /** Foreground reading seconds added by this submission, 0–21600. */
  seconds?: number
  /** Newly learned cards added by this submission, 0–500. */
  cards?: number
  /** Books read in this submission; the host dedupes by id, at most 64 entries. */
  books?: StatsBookRef[]
}
