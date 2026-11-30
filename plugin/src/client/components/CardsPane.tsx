/**
 * Card mode: one paper card at a time, with the deck counter and the bridge
 * back to the source page the card was cut from.
 *
 * Rich (question-led) cards replace the takeaway layout when `card.rich` is
 * present; auto cards keep the original section-title + key-sentence layout.
 * The generation panel sits above the deck and is owned by the Reader.
 */
import type { Card, Chapter } from '../../shared/types.ts'
import type { Api } from '../api.ts'
import { ArrowRightIcon, CardIcon, ChevronLeftIcon, ChevronRightIcon } from '../icons.tsx'
import { GenerationPanel, type GenerationControls } from './GenerationPanel.tsx'
import { RichCardView } from './RichCard.tsx'
import { UnderstandingSection } from './UnderstandingSection.tsx'

export interface CardsPaneProps {
  chapter: Chapter
  /** Zero-based reader position, used for note keys and API calls. */
  chapterPosition: number
  bookId: string
  api: Api
  sessionId?: string
  cardIndex: number
  onCardIndex: (index: number) => void
  onShowOriginal: (page: number) => void
  generation?: GenerationControls
}

function kindLabel(card: Card): string {
  switch (card.kind) {
    case 'qa': return '问答'
    case 'cloze': return '填空'
    default: return '要点'
  }
}

/** Compare labels ignoring case, spacing, and punctuation. */
function labelKey(value: string): string {
  return value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')
}

/**
 * Auto cards use the section title as both their label and their face, so the
 * top line collapses to the section number instead of repeating the heading.
 */
function sectionBadge(card: Card): string {
  const section = card.section ?? kindLabel(card)
  const number = /^(\d+(?:\.\d+)*)\s+/.exec(section)?.[1]
  if (number !== undefined && labelKey(section).endsWith(labelKey(card.front))) return `§${number}`
  return section
}

/** All pages a card touches, with a single-page fallback for old data. */
function cardPages(card: Card): number[] {
  return Array.from(new Set(card.pages.length > 0 ? card.pages : [card.page]))
}

export function CardsPane({
  chapter,
  chapterPosition,
  bookId,
  api,
  sessionId,
  cardIndex,
  onCardIndex,
  onShowOriginal,
  generation,
}: CardsPaneProps) {
  const cards = chapter.cards
  const generationPanel = generation === undefined
    ? null
    : <GenerationPanel chapter={chapter} {...generation} />

  if (cards.length === 0) {
    return (
      <div className="p2c-cards">
        {generationPanel}
        <div className="p2c-blank">
          <span className="p2c-blank-icon"><CardIcon size={18} /></span>
          <h3 className="p2c-blank-title">本章暂无卡片</h3>
          <p className="p2c-blank-note">
            自动生成卡片的阶段没有为本篇内容留下卡片，可以直接阅读原文，或用当前模型生成问答精读卡。
          </p>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={() => onShowOriginal(chapter.startPage)}>
            阅读原文
          </button>
        </div>
      </div>
    )
  }

  const card = cards[cardIndex] ?? cards[0]
  if (card === undefined) return null
  const activeIndex = cards[cardIndex] === undefined ? 0 : cardIndex
  const pages = cardPages(card)
  const section = sectionBadge(card)

  return (
    <div className="p2c-cards">
      {generationPanel}

      <div className="p2c-cards-meta">
        <span>
          第 <strong>{chapter.index}</strong> 章 · {cards.length} 张卡片
        </span>
        <span>p.{card.page}</span>
      </div>

      {card.rich !== undefined ? (
        <RichCardView
          card={card}
          chapter={chapter}
          chapterPosition={chapterPosition}
          cardIndex={activeIndex}
          total={cards.length}
          bookId={bookId}
          api={api}
          {...(sessionId === undefined ? {} : { sessionId })}
          onShowOriginal={onShowOriginal}
        />
      ) : (
        <article
          className="p2c-paper-card"
          tabIndex={0}
          role="group"
          aria-roledescription="学习卡片"
          aria-label={`第 ${activeIndex + 1} 张，共 ${cards.length} 张：${card.front}`}
        >
          <div className="p2c-card-topline">
            <span className="p2c-section-label">{section}</span>
            <span className="p2c-card-index">{activeIndex + 1} / {cards.length}</span>
          </div>

          <h3 className="p2c-card-front">{card.front}</h3>

          <div className="p2c-card-back">
            <span className="p2c-card-back-label">要点</span>
            <p>{card.back}</p>
          </div>

          <blockquote className="p2c-excerpt">
            <p>{card.excerpt}</p>
            <div className="p2c-page-pills" aria-label="原文页码">
              {pages.map(page => (
                <span className="p2c-page-pill" key={page}>p.{page}</span>
              ))}
            </div>
          </blockquote>

          <section className="p2c-understanding p2c-understanding-inline" aria-label="用自己的话说一遍">
            <h4 className="p2c-understanding-title">用自己的话说一遍</h4>
            <UnderstandingSection
              key={`${chapterPosition}:${card.id}`}
              api={api}
              bookId={bookId}
              chapterIndex={chapterPosition}
              cardId={card.id}
              prompt={`这张卡说：${card.front} 用你自己的话讲一遍它的核心结论，以及为什么成立。`}
              {...(sessionId === undefined ? {} : { sessionId })}
            />
          </section>

          <div className="p2c-card-actions">
            <button
              type="button"
              className="p2c-text-btn"
              onClick={() => onShowOriginal(card.page)}
              aria-label={`查看原文第 ${card.page} 页`}
            >
              查看原文 · p.{card.page}
              <ArrowRightIcon size={12} />
            </button>
          </div>
        </article>
      )}

      <div className="p2c-card-nav">
        <button
          type="button"
          className="p2c-nav-btn"
          onClick={() => onCardIndex(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="上一张卡片"
        >
          <ChevronLeftIcon size={14} />
          上一张
        </button>
        <span className="p2c-card-counter" aria-live="polite">{activeIndex + 1} / {cards.length}</span>
        <button
          type="button"
          className="p2c-nav-btn"
          onClick={() => onCardIndex(activeIndex + 1)}
          disabled={activeIndex >= cards.length - 1}
          aria-label="下一张卡片"
        >
          下一张
          <ChevronRightIcon size={14} />
        </button>
      </div>

      {cards.length > 1 && (
        <p className="p2c-kbd-hint" aria-hidden="true">
          <kbd>←</kbd> <kbd>→</kbd> 切换卡片
        </p>
      )}
    </div>
  )
}
