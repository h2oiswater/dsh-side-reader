/**
 * Deterministic card derivation: one card per section (plus extra cards for
 * long sections), each backed by a contiguous verbatim excerpt.
 */

import type { Block, BookLanguage, Card } from '../shared/types.ts'
import { cleanTitle, copyFor, countWords, joinSentences, splitSentences } from './text.ts'

/** Card-size budget: roughly one card per 300 words, capped at three per section. */
const WORDS_PER_CARD = 300
const MAX_CARDS_PER_SECTION = 3
const MAX_EXCERPT_CHARS = 600
const MAX_BACK_CHARS = 400

/** The section a card set is generated for. `label` is null for whole-chapter cards. */
export interface CardSection {
  label: string | null
  title: string
  blocks: readonly Block[]
}

interface SourcedSentence {
  text: string
  page: number
}

const EN_DEFINITION = /\b(?:is called|we call|the term|refers to|is defined|is described as|means|denotes)\b/i
const EN_NORMATIVE = /\b(?:should|must|never|always|important|key|principle|therefore|thus|in conclusion|the result|the goal)\b/i
const ZH_DEFINITION = /称为|称之为|叫做|指的是|是指|所谓|定义/
const ZH_NORMATIVE = /应该|必须|绝不|决不|始终|总是|重要|关键|原则|因此|所以|总之|结论/

const STOP_WORDS = new Set([
  'about', 'after', 'again', 'also', 'because', 'been', 'before', 'being', 'between', 'both', 'each',
  'from', 'have', 'into', 'more', 'most', 'only', 'other', 'over', 'such', 'than', 'that', 'their',
  'there', 'these', 'they', 'this', 'those', 'through', 'under', 'very', 'what', 'when', 'where',
  'which', 'while', 'with', 'would', 'your',
])

function sentenceScore(text: string, language: BookLanguage, topicTerms: readonly string[]): number {
  let score = 0
  const definition = language === 'zh' ? ZH_DEFINITION : EN_DEFINITION
  const normative = language === 'zh' ? ZH_NORMATIVE : EN_NORMATIVE
  if (definition.test(text)) score += 3
  if (normative.test(text)) score += 1.2
  const words = countWords(text, language)
  if (language === 'zh') {
    if (words >= 20 && words <= 100) score += 1
    if (words > 140) score -= 1.5
  } else {
    if (words >= 12 && words <= 55) score += 1
    if (words > 70) score -= 1.5
  }
  const lowered = text.toLowerCase()
  for (const term of topicTerms) if (lowered.includes(term)) score += 0.5
  return score
}

function topicTermsOf(title: string, language: BookLanguage): string[] {
  const cleaned = cleanTitle(title)
  if (language === 'zh') {
    return cleaned.split(/[\s，。；：、！？（）“”]+/).filter(part => part.length >= 2 && part.length <= 8)
  }
  return cleaned.split(/[^A-Za-z0-9-]+/)
    .map(word => word.toLowerCase())
    .filter(word => word.length >= 5 && !STOP_WORDS.has(word))
}

function collectSentences(blocks: readonly Block[], language: BookLanguage): SourcedSentence[] {
  const sentences: SourcedSentence[] = []
  for (const block of blocks) {
    if (block.kind !== 'para') continue
    for (const text of splitSentences(block.text, language)) {
      if (text.trim()) sentences.push({ text, page: block.page })
    }
  }
  return sentences
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Split a section into contiguous sentence groups, at least two sentences each. */
function partitionSentences(sentences: readonly SourcedSentence[], count: number, language: BookLanguage): SourcedSentence[][] {
  if (count <= 1) return [sentences.slice()]
  const weights = sentences.map(sentence => Math.max(1, countWords(sentence.text, language)))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const groups: SourcedSentence[][] = []
  let start = 0
  for (let group = 0; group < count; group++) {
    if (group === count - 1) {
      groups.push(sentences.slice(start))
      break
    }
    const cardsLeft = count - group
    const target = (total * (group + 1)) / count
    const maxEnd = sentences.length - (cardsLeft - 1) * 2
    let end = start
    let accumulated = 0
    while (end < maxEnd && (accumulated < target || end - start < 2)) {
      accumulated += weights[end] ?? 0
      end++
    }
    groups.push(sentences.slice(start, end))
    start = end
  }
  return groups.filter(group => group.length > 0)
}

function bestSentenceIndex(group: readonly SourcedSentence[], language: BookLanguage, topicTerms: readonly string[]): number {
  let best = 0
  let bestScore = Number.NEGATIVE_INFINITY
  for (const [index, sentence] of group.entries()) {
    const score = sentenceScore(sentence.text, language, topicTerms)
    if (score > bestScore) {
      best = index
      bestScore = score
    }
  }
  return best
}

interface ExcerptWindow {
  sentences: SourcedSentence[]
  /** The key sentence's position inside `sentences`. */
  keyIndex: number
}

/** Up to four sentences around the key sentence, keeping the key included. */
function excerptWindow(group: readonly SourcedSentence[], keyIndex: number): ExcerptWindow {
  let start = Math.max(0, keyIndex - 1)
  let end = Math.min(group.length, start + 4)
  if (end - start < 2 && end < group.length) end++
  if (end - start < 2 && start > 0) start--
  return { sentences: group.slice(start, end), keyIndex: keyIndex - start }
}

function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit)
  const boundary = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('。'), cut.lastIndexOf('，'))
  return `${(boundary > limit * 0.6 ? cut.slice(0, boundary) : cut).trimEnd()}…`
}

/**
 * Keep 2–4 contiguous sentences within the character budget, shrinking from
 * the side away from the key sentence so `back` is always quoted verbatim.
 */
function chooseExcerpt(window: ExcerptWindow, language: BookLanguage): SourcedSentence[] {
  let from = 0
  let to = window.sentences.length
  while (to - from > 2) {
    const joined = joinSentences(window.sentences.slice(from, to).map(sentence => sentence.text), language)
    if (joined.length <= MAX_EXCERPT_CHARS) break
    if (window.keyIndex >= to - 2) from++
    else to--
  }
  return window.sentences.slice(from, to)
}

/**
 * Build the cards for one section. The first card is always produced when the
 * section has readable prose; long sections receive contiguous extra cards.
 */
export function buildCards(section: CardSection, chapterIndex: number, sectionIndex: number, language: BookLanguage): Card[] {
  const sentences = collectSentences(section.blocks, language)
  if (sentences.length === 0) return []
  const copy = copyFor(language)
  const words = sentences.reduce((sum, sentence) => sum + countWords(sentence.text, language), 0)
  const wanted = clamp(Math.round(words / WORDS_PER_CARD), 1, MAX_CARDS_PER_SECTION)
  const count = clamp(wanted, 1, Math.max(1, Math.floor(sentences.length / 2)))
  const groups = partitionSentences(sentences, count, language)
  const topicTerms = topicTermsOf(section.title, language)
  const front = cleanTitle(section.title) || copy.takeawayHeading

  const cards: Card[] = []
  for (const [groupIndex, group] of groups.entries()) {
    const keyIndex = bestSentenceIndex(group, language, topicTerms)
    const key = group[keyIndex]
    if (!key) continue
    const excerptSentences = chooseExcerpt(excerptWindow(group, keyIndex), language)
    if (excerptSentences.length === 0) continue
    const pages = [...new Set(excerptSentences.map(sentence => sentence.page))].sort((left, right) => left - right)
    cards.push({
      id: `ch${chapterIndex}-s${sectionIndex}-${groupIndex + 1}`,
      section: section.label,
      front,
      back: truncate(key.text, MAX_BACK_CHARS),
      excerpt: truncate(joinSentences(excerptSentences.map(sentence => sentence.text), language), MAX_EXCERPT_CHARS),
      page: pages[0] ?? key.page,
      pages,
      kind: 'takeaway',
      origin: 'auto',
    })
  }
  return cards
}
