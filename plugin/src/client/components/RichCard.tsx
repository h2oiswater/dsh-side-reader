/**
 * The rich, question-led card proven in the ch04/ch10 reference decks.
 *
 * Reading order is deliberately not the Markdown order: the question, card
 * face, and both code figures come first; the author's argument and the recall
 * prompt sit in collapsed `<details>`. Code keeps one logical line per rendered
 * row (block-level spans) so `<pre>` can scroll horizontally without folding
 * the listing into one line.
 */
import type {
  Card,
  CardOrigin,
  Chapter,
  CodeFigure,
  NewExample,
  OfficialCode,
  RichCard,
} from '../../shared/types.ts'
import type { Api } from '../api.ts'
import { ArrowRightIcon } from '../icons.tsx'
import { UnderstandingSection } from './UnderstandingSection.tsx'

export interface RichCardViewProps {
  card: Card
  chapter: Chapter
  /** Zero-based reader position, used for the note key. */
  chapterPosition: number
  cardIndex: number
  total: number
  bookId: string
  api: Api
  /** Injected by the DSH tab body; the host uses it for the review model route. */
  sessionId?: string
  onShowOriginal: (page: number) => void
}

const ORIGIN_BADGE: Record<CardOrigin, { label: string; className: string }> = {
  auto: { label: '精读', className: 'is-auto' },
  curated: { label: '手写', className: 'is-curated' },
  llm: { label: '模型', className: 'is-llm' },
}

const LANGUAGE_LABEL: Record<string, string> = {
  c: 'C',
  cpp: 'C++',
  java: 'Java',
  dart: 'Dart',
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  tcl: 'Tcl',
  shell: 'Shell',
  sql: 'SQL',
  text: '文本',
  mixed: '混合',
  other: '其他',
}

function languageLabel(figure: CodeFigure): string {
  if (figure.language === 'mixed' && figure.languages !== undefined && figure.languages.length > 0) {
    return figure.languages.map(language => LANGUAGE_LABEL[language] ?? language).join(' / ')
  }
  return LANGUAGE_LABEL[figure.language] ?? figure.language
}

/** One block-level row per logical line; blank lines stay visible. */
function CodeFigure({ figure, kind }: { figure: CodeFigure; kind: 'official' | 'new' }) {
  const lines = figure.code.split('\n')
  const provenance = (figure as OfficialCode).provenanceLabel
  return (
    <figure className={`p2c-code p2c-code-${kind}`}>
      <figcaption className="p2c-code-head">
        <strong className="p2c-code-caption">{figure.caption}</strong>
        <span className="p2c-code-source">{figure.sourceNote}</span>
      </figcaption>
      <div className="p2c-code-badges">
        <span className="p2c-code-badge">{languageLabel(figure)}</span>
        {provenance !== undefined && (
          <span className={`p2c-prov-badge is-${(figure as OfficialCode).provenance}`}>{provenance}</span>
        )}
        {kind === 'new' && (figure as NewExample).focus !== undefined && (
          <span className="p2c-code-badge p2c-code-focus">{(figure as NewExample).focus}</span>
        )}
      </div>
      <pre className="p2c-code-pre" tabIndex={0} aria-label={`${figure.caption} 代码`}>
        <code>
          {lines.map((line, index) => (
            <span className="p2c-code-line" key={index}>
              <span className="p2c-code-ln" aria-hidden="true">{index + 1}</span>
              <span className="p2c-code-text">{line === '' ? '\u00a0' : line}</span>
            </span>
          ))}
        </code>
      </pre>
    </figure>
  )
}

/** Split `§4.1 · PDF 31 页…` into the label chip and the remaining guidance. */
function splitBackToBook(rich: RichCard): { label: string | undefined; text: string } {
  const label = rich.backToBook.sectionsLabel?.trim()
  const text = rich.backToBook.text.trim()
  if (label !== undefined && label !== '' && text.startsWith(label)) {
    return { label, text: text.slice(label.length).replace(/^[\s·,，]+/, '') }
  }
  return { label: label === '' ? undefined : label, text }
}

function RichCardBody({
  card,
  chapter,
  chapterPosition,
  cardIndex,
  total,
  bookId,
  api,
  sessionId,
  onShowOriginal,
}: RichCardViewProps) {
  const rich = card.rich as RichCard
  const origin = ORIGIN_BADGE[card.origin] ?? ORIGIN_BADGE.auto
  const official: OfficialCode | undefined = rich.officialCode
  const newExample: NewExample | undefined = rich.newExample
  const jumpPage = official?.pages[0] ?? rich.backToBook.pages[0] ?? card.page
  const backToBook = splitBackToBook(rich)

  return (
    <article
      className="p2c-paper-card p2c-rich-card"
      tabIndex={0}
      role="group"
      aria-roledescription="学习卡片"
      aria-label={`第 ${cardIndex + 1} 张，共 ${total} 张：${rich.question}`}
    >
      <div className="p2c-rich-eyebrow">
        <span className="p2c-rich-eyebrow-text">
          第 {chapter.index} 章 / 卡片 {rich.num} · {rich.tag}
        </span>
        <span className={`p2c-origin-badge ${origin.className}`}>{origin.label}</span>
        <span className="p2c-nav-chip">{rich.nav}</span>
      </div>

      <h3 className="p2c-rich-question">{rich.question}</h3>
      <p className="p2c-rich-lead">{rich.cardFace}</p>

      {official !== undefined && (
        <>
          <CodeFigure figure={official} kind="official" />
          {official.note !== undefined && <p className="p2c-code-note">{official.note}</p>}
        </>
      )}

      {newExample !== undefined && (
        <>
          <CodeFigure figure={newExample} kind="new" />
          <p className="p2c-code-note">{newExample.prose}</p>
        </>
      )}

      <details className="p2c-rich-details" open>
        <summary>作者的论证与书中例子</summary>
        <h4 className="p2c-detail-heading">作者的论证</h4>
        <p className="p2c-detail-body">{rich.expansion}</p>
        <h4 className="p2c-detail-heading">书中例子</h4>
        <p className="p2c-detail-body">{rich.bookExample}</p>
        {newExample?.prose !== undefined && (
          <>
            <h4 className="p2c-detail-heading">新例子</h4>
            <p className="p2c-detail-body">{newExample.prose}</p>
          </>
        )}
      </details>

      <details className="p2c-rich-details p2c-recall" open>
        <summary>用自己的话说一遍</summary>
        <UnderstandingSection
          api={api}
          bookId={bookId}
          chapterIndex={chapterPosition}
          cardId={card.id}
          prompt={rich.recall}
          {...(sessionId === undefined ? {} : { sessionId })}
        />
      </details>

      <footer className="p2c-rich-footer">
        <div className="p2c-backbook">
          <span className="p2c-backbook-label">回原书</span>
          <span className="p2c-backbook-text">
            {backToBook.label !== undefined && (
              <>
                <span className="p2c-backbook-section">{backToBook.label}</span>
                {' '}
              </>
            )}
            {backToBook.text}
          </span>
        </div>
        <div className="p2c-rich-footer-row">
          <span className="p2c-card-counter" aria-hidden="true">{cardIndex + 1} / {total}</span>
          <div className="p2c-page-pills" aria-label="回原书页码">
            {rich.backToBook.pages.map(page => (
              <button
                type="button"
                className="p2c-page-pill p2c-page-pill-btn"
                key={page}
                onClick={() => onShowOriginal(page)}
                aria-label={`查看原文第 ${page} 页`}
              >
                p.{page}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="p2c-text-btn p2c-rich-jump"
            onClick={() => onShowOriginal(jumpPage)}
            aria-label={`查看原文第 ${jumpPage} 页`}
          >
            查看原文 · p.{jumpPage}
            <ArrowRightIcon size={12} />
          </button>
        </div>
      </footer>
    </article>
  )
}

export function RichCardView(props: RichCardViewProps) {
  // Keyed by chapter + card so switching cards restores the right note and a
  // chapter switch cannot reuse the previous chapter's textarea state.
  return <RichCardBody key={`${props.chapterPosition}:${props.card.id}`} {...props} />
}
