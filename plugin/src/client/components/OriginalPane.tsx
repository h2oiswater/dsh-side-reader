/**
 * Original mode: the chapter as an article, with page markers wherever the PDF
 * page changes and a scroll bridge from the card that opened it.
 */
import { useEffect, useMemo, type RefObject } from 'react'
import type { Block, BookLanguage, Chapter } from '../../shared/types.ts'
import { formatCount, sameTitle } from '../format.ts'
import { ArrowRightIcon, BackIcon, TextIcon } from '../icons.tsx'

export interface OriginalPaneProps {
  chapter: Chapter
  /** Drives `lang` so CJK justification and English hyphenation both behave. */
  language?: BookLanguage
  scrollPage: number | null
  scrollRef: RefObject<HTMLDivElement>
  onScrolled: () => void
  onBackToCards: () => void
}

interface PageGroup {
  page: number
  blocks: Block[]
}

function groupByPage(blocks: Block[]): PageGroup[] {
  const groups: PageGroup[] = []
  for (const block of blocks) {
    const last = groups[groups.length - 1]
    if (last !== undefined && last.page === block.page) last.blocks.push(block)
    else groups.push({ page: block.page, blocks: [block] })
  }
  return groups
}

/** Exact page group, else the first later one, else the last group. */
function findPageTarget(container: HTMLElement, page: number): HTMLElement | null {
  const exact = container.querySelector<HTMLElement>(`[data-page="${page}"]`)
  if (exact !== null) return exact
  let fallback: HTMLElement | null = null
  for (const group of container.querySelectorAll<HTMLElement>('[data-page]')) {
    const candidate = Number(group.dataset.page)
    if (!Number.isFinite(candidate)) continue
    fallback = group
    if (candidate >= page) return group
  }
  return fallback
}

function renderBlock(block: Block, key: string) {
  if (block.kind === 'heading') {
    return block.level === 1
      ? <h3 key={key}>{block.text}</h3>
      : <h4 key={key}>{block.text}</h4>
  }
  return <p key={key}>{block.text}</p>
}

export function OriginalPane({
  chapter,
  language = 'other',
  scrollPage,
  scrollRef,
  onScrolled,
  onBackToCards,
}: OriginalPaneProps) {
  const lang = language === 'zh' ? 'zh-Hans' : language === 'en' ? 'en' : undefined
  const blocks = useMemo(() => {
    const first = chapter.blocks[0]
    if (
      first !== undefined
      && first.kind === 'heading'
      && first.level === 1
      && sameTitle(first.text, chapter.title)
    ) {
      return chapter.blocks.slice(1)
    }
    return chapter.blocks
  }, [chapter])

  const groups = useMemo(() => groupByPage(blocks), [blocks])

  useEffect(() => {
    if (scrollPage === null) return
    const container = scrollRef.current
    if (container === null) {
      onScrolled()
      return
    }
    const target = findPageTarget(container, scrollPage)
    if (target !== null) {
      const top = target.getBoundingClientRect().top
        - container.getBoundingClientRect().top
        + container.scrollTop
      container.scrollTo({ top: Math.max(0, top - 6), behavior: 'smooth' })
    }
    onScrolled()
  }, [scrollPage, scrollRef, onScrolled])

  return (
    <article className="p2c-original" lang={lang} aria-label={`${chapter.title} 原文`}>
      <div className="p2c-article-top">
        <span className="p2c-article-eyebrow">第 {chapter.index} 章</span>
        <button type="button" className="p2c-link-btn" onClick={onBackToCards}>
          <BackIcon size={12} />
          回到卡片
        </button>
      </div>

      <header className="p2c-article-head">
        <h2 className="p2c-article-title">{chapter.title}</h2>
        <div className="p2c-article-meta">
          <span>p.{chapter.startPage}–{chapter.endPage}</span>
          <span>{formatCount(chapter.wordCount)} 词</span>
          <span>{chapter.cards.length} 张卡片</span>
        </div>
      </header>

      {groups.length === 0 ? (
        <div className="p2c-blank" style={{ marginTop: '18px' }}>
          <span className="p2c-blank-icon"><TextIcon size={18} /></span>
          <h3 className="p2c-blank-title">本章暂无原文</h3>
          <p className="p2c-blank-note">解析器没有为本章保留可读文本，可以先查看卡片或重新导入 PDF。</p>
          <button type="button" className="p2c-btn p2c-btn-primary" onClick={onBackToCards}>
            回到卡片
          </button>
        </div>
      ) : (
        groups.map((group) => (
          <section className="p2c-page-group" data-page={group.page} key={group.page} aria-label={`第 ${group.page} 页`}>
            <div className="p2c-page-marker">p.{group.page}</div>
            {group.blocks.map((block, index) => renderBlock(block, `${group.page}-${index}`))}
          </section>
        ))
      )}

      <div className="p2c-original-end">
        <button type="button" className="p2c-link-btn" onClick={onBackToCards}>
          回到卡片
          <ArrowRightIcon size={12} />
        </button>
      </div>
    </article>
  )
}
