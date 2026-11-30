/** Original sample text, code, and activity for the standalone preview. */
import { addDaysKey, dayKeyOf } from '../src/shared/stats.ts'
import type { Block, BookDetail, BookSummary, Card, Chapter, DayStats, RichCard } from '../src/shared/types.ts'

type SampleSection = { page: number; title: string; takeaway: string; text: string; pages?: number[] }

function takeawayChapter(index: number, title: string, sections: SampleSection[]): Chapter {
  const startPage = sections[0]?.page ?? 1
  const endPage = sections.at(-1)?.page ?? startPage
  const blocks: Block[] = [{ kind: 'heading', level: 1, page: startPage, text: title }]
  const cards = sections.map(({ page, pages = [page], title, takeaway, text }, sectionIndex): Card => {
    blocks.push({ kind: 'heading', level: 2, page, text: title }, { kind: 'para', page, text })
    return {
      id: `preview-${index}-${sectionIndex + 1}`,
      section: title,
      front: title,
      back: takeaway,
      excerpt: text,
      page,
      pages,
      kind: 'takeaway',
      origin: 'auto',
    }
  })
  return { index, num: index, title, startPage, endPage, blocks, cards, wordCount: textLength(blocks) }
}

function textLength(blocks: Block[]): number {
  return blocks.reduce((length, block) => length + block.text.length, 0)
}

const observation = takeawayChapter(1, '第一把尺子', [
  {
    page: 1, pages: [1, 2], title: '先记下能观察到的事',
    takeaway: '一条有用的观察写明时间、位置和眼前的现象。',
    text: '清早打开温室时，靠门的叶片挂着水珠，内侧的叶片是干的。如果只记“叶子很湿”，第二天便很难判断该去哪里看。记录时先给苗架编号，再写下巡查时间，最后描述变化。连着几天用同一个位置和时段观察，才看得出短暂的水珠与持久的湿润有什么区别。',
  },
  {
    page: 2, title: '用同一把尺子比较',
    takeaway: '把刻度尺放在花盆的同一侧，每次从土面量到同一个位置。',
    text: '给豆苗量高时，先在花盆边贴一小块纸胶带。下次巡查，把尺子贴着标记立起来，从土面量到主茎的顶端。如果叶片刚好伸得更高，也继续量主茎。这样记下来的差值表达的是主茎的变化，便于回看同一盆苗的生长趋势。',
  },
  {
    page: 3, title: '给异常留一行备注',
    takeaway: '搬动、换盆或修剪之后，把发生过的事写在读数旁边。',
    text: '周三换了一个更深的花盆，豆苗露在土面上的部分随即变短。当天的备注写着“换盆，土面抬高一指”。以后回看曲线的人就能把这段落差和换盆的时间对上，也知道为什么从当天起需要重新建立基线。',
  },
  {
    page: 4, title: '允许记录有空白',
    takeaway: '漏掉一次巡查时，保留空值和原因，下一次从实测值继续。',
    text: '温室关门维修的那个早上没有人去量豆苗。表格当天的高度一栏留空，旁边写上“维修停查”。连线画图时保留这个缺口；恢复巡查后，两边的实测值仍能交代变化发生的大致时段。',
  },
])

const watering = takeawayChapter(2, '安排浇水', [
  {
    page: 5, title: '在动手前检查花盆',
    takeaway: '用重量和土面下的湿度交叉判断是否该浇水。',
    text: '早班先提起花盆估计重量，再查看土面下的干湿。表面受风容易先干，盆底仍可能有水。浇水时分小杯慢慢倒，留出时间让水渗过根团。记录要分开写清已经倒入多少水和托盘接到了多少水。最后清空托盘，避免根团长时间泡水。',
  },
  {
    page: 6, title: '按苗架分组安排回访',
    takeaway: '把薄叶苗和耐旱苗分开记，分别设定下次检查的时段。',
    text: '值班板上写两条独立的回访计划。午后检查薄叶苗有没有失水，隔天再检查耐旱苗的重量。交班时写明哪几盆还要观察、谁负责复核。下一班用同一条记录填上复查结果，保留从第一次观察到处理完毕的过程。',
  },
])

const lighting = takeawayChapter(3, '给光线画一张图', [{
  page: 7, title: '比较同一时段的影子',
  takeaway: '在同一时段标记影子的边缘，找到苗架上的稳定遮挡。',
  text: '周一和周四分别在午前描下横梁的影子。两次都落在苗架的左后角，说明这一块地方长期少一段直射光。把这个特点标在苗架图上，换盆时就有一个明确的参照。',
}])

const sourceCode = [
  'function recordReading({ tray, observedAt, moisturePercent, sensorLabel, calibrationVersion }) {',
  '  if (moisturePercent === null) return { tray, observedAt, state: "missing" };',
  '  return { tray, observedAt, moisturePercent, sensorLabel, calibrationVersion };',
  '}',
]
const exampleCode = [
  'const beforeRain = { path: "north", depthMm: 0 };',
  '',
  '  ',
  'const afterRain = { path: "north", depthMm: null };',
  'const label = reading => reading.depthMm ?? "待测";',
  'label(beforeRain); // 0',
  'label(afterRain);  // 待测',
]

export const FIRST_RICH_CARD = {
  num: '01', nav: '空值与零', tag: '理解原理',
  question: '为什么温室记录要区分“没有读数”和“读数为零”？',
  cardFace: '零是仪器给出的读数，空值表示这次没有测到。分开记录，回看日志时才能知道哪里需要补测。',
  expansion: '整理一周的数据时，先筛出缺失的条目，再用实际测到的数值计算变化。若把缺失填成零，图上会出现并未发生的突然下降，值班人员也找不到该复核的传感器。',
  bookExample: '北侧苗盘的传感器拔下来校准时，日志把湿度留空并写上时间。翌日接回后，第一次读数重新进入湿度曲线，缺失时段仍然可见。',
  officialCode: {
    caption: '清单 4.1 · 保存一次湿度观测', language: 'JavaScript',
    sourceNote: 'JavaScript · 预览样文章节 · p.10 · 逐字照录',
    code: sourceCode.join('\n'), lineCount: sourceCode.length,
    page: 'p.10', pages: [10], provenance: 'verbatim', provenanceLabel: '逐字照录',
  },
  newExample: {
    caption: '新例子 · 小径积水记录', language: 'JavaScript', sourceNote: 'JavaScript · 预览样例',
    code: exampleCode.join('\n'), lineCount: exampleCode.length,
    prose: '北门小径在下雨前量到 0 毫米。雨后还没人去量，表上显示“待测”。安排复查的人一眼就能找到缺掉的记录。',
  },
  recall: '如果一台仪表断开了一小时，报表应当怎样显示那一小时？恢复后的第一条实测值又该放在哪里？',
  backToBook: { text: '§4.1 · PDF 8 页看日志字段，10 页看保存示例', sections: ['4.1'], sectionsLabel: '§4.1', pages: [8, 10] },
} satisfies RichCard

type RichPrompt = Pick<RichCard, 'nav' | 'question' | 'cardFace' | 'expansion' | 'bookExample' | 'recall'>

function packCard(rich: RichCard, origin: 'curated' | 'llm', deck: string): Card {
  return {
    id: `${origin}-${deck}-${rich.num}`,
    section: rich.backToBook.sectionsLabel ?? null,
    front: rich.question,
    back: rich.cardFace,
    excerpt: rich.bookExample,
    page: rich.officialCode?.pages[0] ?? rich.backToBook.pages[0] ?? 1,
    pages: rich.backToBook.pages,
    kind: 'qa',
    origin,
    rich,
  }
}

function richPrompts(prompts: RichPrompt[], chapter: number, page: number, start: number): RichCard[] {
  return prompts.map((prompt, index) => {
    const number = start + index
    const section = `§${chapter}.${number}`
    return {
      ...prompt,
      num: String(number).padStart(2, '0'),
      tag: '应用判断',
      backToBook: { text: `${section} · PDF ${page} 页看这一节`, sections: [section.slice(1)], sectionsLabel: section, pages: [page] },
    }
  })
}

const logPrompts = richPrompts([
  { nav: '统一单位', question: '什么时候应当换算旧读数？', cardFace: '合并表格前先把数值换到同一种单位。', expansion: '保留输入的单位和读数，再计算报表用的标准值。', bookExample: '量杯用毫升标识，大桶的刻度用升。两种记录汇总时都换算为毫升。', recall: '两杯各 250 毫升和一桶 1 升加起来是多少毫升？' },
  { nav: '校准记录', question: '为什么读数要附上校准版本？', cardFace: '版本帮助值班人员解释同一传感器的读数何时发生了变化。', expansion: '校准前和校准后的读数分别使用当时的换算关系。', bookExample: '更换探头后，小组在日志里登记了新的校准版本。', recall: '发现曲线跳变时，你会把哪个时间和校准记录对照？' },
  { nav: '观测时间', question: '补交的读数要记在哪一分钟？', cardFace: '曲线按观测时间排序，提交时间另存一栏。', expansion: '巡检记录往往在回到值班室才录入，两个时间各有用途。', bookExample: '早班在 8 点测了两盆苗，9 点才把纸条上的数字录进表格。', recall: '如果补录昨天的纸条，记录中哪两个时间会不同？' },
  { nav: '复核任务', question: '谁应该接手一条待复核的记录？', cardFace: '交班时给每条待复核记录写明接手人和检查时段。', expansion: '接手人在可比的时间段重复测量，并将结果附到旧记录。', bookExample: '北侧苗盘失去读数后，午班接手检查插头和探头。', recall: '你会在交班表的哪几个字段里写这件事？' },
  { nav: '更正值', question: '填错量杯刻度后，怎样保留更正线索？', cardFace: '保留原值和更正值，写上更正时间和原因。', expansion: '回看每日用水量时，读者能追溯哪一条原始记录改过。', bookExample: '值班员发现把 120 毫升抄成了 210 毫升，当天补了一条更正。', recall: '如果两个合计值都被引用过，你会怎样标注更正？' },
], 4, 11, 2)

const logTitle = '把温室读数写进日志'
const logBlocks: Block[] = [
  { kind: 'heading', level: 1, page: 8, text: logTitle },
  { kind: 'heading', level: 2, page: 8, text: '§4.1 记录观测与缺失' },
  { kind: 'para', page: 8, text: FIRST_RICH_CARD.expansion },
  { kind: 'para', page: 9, text: FIRST_RICH_CARD.bookExample },
  { kind: 'para', page: 10, text: FIRST_RICH_CARD.officialCode.caption },
  ...sourceCode.map((text): Block => ({ kind: 'para', page: 10, text })),
  ...logPrompts.flatMap((prompt): Block[] => [
    { kind: 'heading', level: 2, page: 11, text: prompt.nav },
    { kind: 'para', page: 11, text: `${prompt.expansion}${prompt.bookExample}` },
  ]),
]

const logging: Chapter = {
  index: 4, num: 4, title: logTitle, startPage: 8, endPage: 11,
  wordCount: textLength(logBlocks), blocks: logBlocks,
  cards: [FIRST_RICH_CARD, ...logPrompts].map(card => packCard(card, 'curated', 'greenhouse-log')),
}

const wateringPrompts = richPrompts([
  { nav: '检查重量', question: '什么时候可以先掂一下花盆，再决定要不要浇水？', cardFace: '每次浇水前先用重量判断盆里是否还有水，再查土面下的湿度。', expansion: '托盘排干后给同一盆苗留一次重量参照，下次提起时便有可比的手感。', bookExample: '靠门的苗盆表面已经发白，早班提起后仍觉得很沉，于是先查了盆土。', recall: '两盆土面都干了，其中一盆明显更沉，你会接着检查什么？' },
  { nav: '分次浇水', question: '分小杯慢慢倒，给根团留出了什么？', cardFace: '每杯之间留出渗水时间，水能逐渐润湿根团。', expansion: '停一下再倒可以观察水是渗下去了，还是沿盆壁流到托盘里。', bookExample: '值班员倒完第一杯后稍等片刻，再查看托盘。', recall: '倒完第一小杯后，你会看哪两个地方？' },
  { nav: '独立计量', question: '为什么要分别记下倒了多少水、托盘又接到了多少？', cardFace: '两个数帮助判断有多少水流过了花盆。', expansion: '把倒入量和流出量分别记在同一行，交班时可以看出这次浇水的情况。', bookExample: '浇入 200 毫升后，托盘接到 40 毫升。', recall: '你会在表格里给托盘的水设什么列名？' },
], 2, 5, 1).concat(richPrompts([
  { nav: '分组回访', question: '哪些苗应该放在同一条回访计划里？', cardFace: '按观察到的失水速度分组，为各组安排巡查时段。', expansion: '给每条计划标出苗架和花盆，接班后就能按组查苗。', bookExample: '薄叶苗午后回查，另一架耐旱苗第二天再看。', recall: '一盆苗搬错了架子，计划上需要更新什么？' },
  { nav: '交班信息', question: '一条待复查记录应该告诉下一班什么？', cardFace: '写清花盆位置、复查时间和负责复核的人。', expansion: '复核人员用原记录附上结果，后来可以对照处理前后的差别。', bookExample: '早班请午班复核二号苗架边上的一盆豆苗。', recall: '接班时，怎样知道同事已经完成了复核？' },
  { nav: '结束复查', question: '什么时候可以把一次回访标为完成？', cardFace: '观察结果已经写好，后续需要做的事也已交代时，就可以关闭这次回访。', expansion: '保留最后一次检查的时间和结果，让以后查看日志的人能重建过程。', bookExample: '午班记录了豆苗当时的重量，把下一次巡查留给第二天早班。', recall: '回访完成后，表上应该留下哪些信息？' },
], 2, 6, 4))

export const GENERATED_CARDS = wateringPrompts.map(card => packCard(card, 'llm', 'greenhouse-watering'))

function sampleBook(id: string, title: string, importedAt: string, chapters: Chapter[]): BookDetail {
  return {
    id, title, importedAt, chapters,
    pageCount: chapters.at(-1)?.endPage ?? 1,
    chapterCount: chapters.length,
    cardCount: chapters.reduce((total, chapter) => total + chapter.cards.length, 0),
    bytes: 24_576,
    language: 'zh',
    detection: { method: 'outline', confidence: 'high' },
  }
}

export const GREENHOUSE_BOOK = sampleBook('preview-greenhouse', '小温室观察手册', '2025-05-14T08:00:00Z', [observation, watering, lighting, logging])
export const CLOUD_BOOK = sampleBook('preview-clouds', '云影速写簿', '2025-05-12T08:00:00Z', [
  takeawayChapter(1, '沿田埂看云影', [{
    page: 1, title: '给云影找一个参照物',
    takeaway: '选一个固定的地标，记录云影何时越过它。',
    text: '沿田埂走到石桥后停下来。选桥边的木桩作为地标，记下两次云影越过木桩的时间。回程时再做一遍，把两次观察分开写在速写簿里。',
  }]),
])

export function summaryOf(book: BookDetail): BookSummary {
  const { chapters, ...summary } = book
  return summary
}

export const MOCK_BOOKS = [summaryOf(GREENHOUSE_BOOK), summaryOf(CLOUD_BOOK)]

/** Offsets and counts describe fictional activity relative to the browser's day. */
export function previewStatsSeed(now = new Date()): DayStats[] {
  const today = dayKeyOf(now)
  const greenhouse = { id: GREENHOUSE_BOOK.id, title: GREENHOUSE_BOOK.title }
  const clouds = { id: CLOUD_BOOK.id, title: CLOUD_BOOK.title }
  return [
    { offset: 0, minutes: 12, cards: 3, books: [greenhouse] },
    { offset: -1, minutes: 22, cards: 8, books: [greenhouse, clouds] },
    { offset: -2, minutes: 7, cards: 4, books: [clouds] },
    { offset: -4, minutes: 45, cards: 11, books: [greenhouse] },
    { offset: -6, minutes: 4, cards: 1, books: [clouds] },
    { offset: -7, minutes: 11, cards: 5, books: [greenhouse] },
    { offset: -10, minutes: 32, cards: 9, books: [greenhouse, clouds] },
    { offset: -14, minutes: 17, cards: 5, books: [greenhouse] },
    { offset: -15, minutes: 8, cards: 2, books: [clouds] },
    { offset: -21, minutes: 25, cards: 7, books: [clouds] },
    { offset: -22, minutes: 3, cards: 1, books: [greenhouse] },
    { offset: -27, minutes: 9, cards: 4, books: [clouds] },
  ].map(({ offset, minutes, cards, books }) => ({ day: addDaysKey(today, offset), readingSeconds: minutes * 60, cards, books }))
}
