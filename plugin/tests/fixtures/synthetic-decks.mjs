import { BOOK_AUTHOR, BOOK_TITLE } from './synthetic-book.mjs'

function makeReferenceCard(chapter, startPage, offset) {
  const index = offset + 1
  const page = startPage + (offset % 3)
  const section = `${chapter}.${index}`
  const subject = chapter === 4 ? 'rain tray' : 'night marker'
  return {
    num: String(index).padStart(2, '0'),
    nav: `${subject} ${index}`,
    tag: '理解原理',
    question: `What was recorded for ${subject} ${index}?`,
    card_face: `The crew drew a chalk ring beside ${subject} ${index}.`,
    expansion: 'A closed ring meant the crew could see the tally from the gate.',
    book_example: 'The crew wrote a second tally on the underside of a clay tile.',
    recall: 'Draw the mark used for a completed tally.',
    back_to_book: {
      text: `Find the hand-drawn tally in section ${section}.`,
      sections: [section],
      sections_label: `§${section}`,
      pages: [page],
    },
  }
}

function makeReferenceDeck(number, title, start) {
  const end = start + 2
  return {
    id: `synthetic-chapter-${number}`,
    book: { title: BOOK_TITLE, author: BOOK_AUTHOR },
    chapter: { number, title, pdf_pages: { start, end, label: `pp. ${start}–${end}` } },
    cards: Array.from({ length: 6 }, (_, offset) => makeReferenceCard(number, start, offset)),
  }
}

const trayDeck = makeReferenceDeck(4, 'The Rain Trays', 10)
trayDeck.cards[0].back_to_book.pages = [10, 12, 11, 12]
trayDeck.cards[0].official_code = {
  caption: 'Mark a tray that moved indoors',
  language: 'javascript',
  languages: ['javascript'],
  page: 'pp. 10–11',
  pages: [11, 10, 11],
  figure: null,
  section_label: null,
  provenance: 'verbatim',
  provenance_label: '逐字照录',
  transcribed_from: 'text_layer',
  source_note: 'Synthetic rain-tray listing on pages 10 and 11.',
  code: 'const tray = { moved: true }\nconst tally = tray.moved ? "ring" : "dot"',
  line_count: 2,
  note: 'The chalk mark records a move after lunch.',
}
trayDeck.cards[0].new_example = {
  caption: 'Mark a basket that stayed outdoors',
  language: 'python',
  source_note: 'Original practice example for the synthetic fixture.',
  code: 'basket_moved = False\ntally = "ring" if basket_moved else "dot"',
  line_count: 2,
  focus: 'Choose the mark from the movement flag.',
  prose: 'The basket stayed by the gate, so the crew drew a dot.',
  page: null,
}

const markerDeck = makeReferenceDeck(10, 'The Night Markers', 28)
markerDeck.cards[4].official_code = {
  caption: 'The mark at the east gate',
  language: 'javascript',
  page: 'p. 29',
  pages: [29],
  figure: 'Figure 10-A',
  section_label: '§10.5',
  provenance: 'verbatim',
  provenance_label: '逐字照录',
  transcribed_from: 'figure_image',
  source_note: 'Synthetic figure on page 29.',
  code: 'const eastGateMark = "triangle"',
  line_count: 1,
  note: null,
}

export const referenceDecks = [trayDeck, markerDeck]
