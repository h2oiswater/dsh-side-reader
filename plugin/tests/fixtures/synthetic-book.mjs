export const BOOK_ID = '11111111-1111-4111-8111-111111111111'
export const BOOK_TITLE = 'Field Notes on the Button Gardens of Alder Loop'
export const BOOK_AUTHOR = 'Alder Loop Fixture Workshop'

const topics = [
  'A Gate Made of Twine', 'Seed Bells', 'Counting the Blue Buttons',
  'The Rain Trays', 'A Shelf Above the Mud', 'Making Chalk Tags',
  'The Wind Ledger', 'A Pocket for Loose Seeds', 'Low Morning Shadows',
  'The Night Markers', 'A Ruler for Puddles', 'Checking the Hinge',
  'The Return Basket', 'Six Empty Pots', 'The Silver Spool', 'Borrowed Shade',
  'Packing the Work Cart', 'The Second Gate', 'A Map with No Arrow',
  'Weighing the Trays', 'The Last Dry Rag',
]

export function makeSyntheticBook() {
  const chapters = topics.map((title, offset) => {
    const num = offset + 1
    const startPage = offset * 3 + 1
    const endPage = startPage + 2
    const section = `${num}.1 The bench trial`
    const prose = `The Alder Loop crew set a clay token beside the tray for ${title.toLowerCase()}. `
      + 'A second token marked the tray they moved under the awning before lunch.'
    return {
      index: num,
      num,
      title,
      startPage,
      endPage,
      wordCount: prose.split(/\s+/).length,
      blocks: [
        { kind: 'heading', page: startPage, text: `Chapter ${num} ${title}`, level: 1 },
        { kind: 'heading', page: startPage + 1, text: section, level: 2 },
        { kind: 'para', page: startPage + 1, text: prose },
        { kind: 'para', page: endPage, text: 'The crew drew a ring around the second token on the tally sheet.' },
      ],
      cards: [{
        id: `ch${num}-s1-1`,
        section,
        front: 'The bench trial',
        back: 'A second token marked the tray moved under the awning.',
        excerpt: prose,
        page: startPage + 1,
        pages: [startPage + 1, endPage],
        kind: 'takeaway',
        origin: 'auto',
      }],
    }
  })
  return {
    id: BOOK_ID,
    title: BOOK_TITLE,
    author: BOOK_AUTHOR,
    pageCount: chapters.at(-1).endPage,
    chapterCount: chapters.length,
    cardCount: chapters.length,
    importedAt: '2026-01-01T00:00:00.000Z',
    bytes: 8,
    language: 'en',
    detection: { method: 'outline', confidence: 'high', warnings: [] },
    chapters,
  }
}
