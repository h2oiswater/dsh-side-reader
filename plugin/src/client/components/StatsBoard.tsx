/**
 * The 学习统计 board: three today figures, a GitHub-style 30-day heatmap, a level
 * legend, and the window totals — sized to roughly half the height of the
 * original board, with a persisted collapse toggle that reduces it to one
 * abbreviated summary line.
 *
 * Presentational on purpose: the hook (`useStudyStats`) owns timers, network
 * calls, and pending-delta retries, so this component can be rendered from the
 * shelf (and, later, a reader drawer) with plain props. The collapse state is
 * view-only and lives in `localStorage`; it never touches the stats data. Heat
 * cells are non-interactive spans with `title` + `aria-label`; the grid
 * container is a plain `role="group"` with a short label rather than
 * `role="img"`, because labelled children inside an image role are not
 * reachable for assistive tech.
 */
import { useCallback, useState } from 'react'
import type { CSSProperties } from 'react'
import { HEAT_LEVELS, heatGrid, type HeatCell } from '../../shared/stats.ts'
import type { StudyStats } from '../../shared/types.ts'
import { formatDayLabel, formatStatsDuration } from '../format.ts'
import { ChevronDownIcon, RefreshIcon } from '../icons.tsx'

export interface StatsBoardProps {
  stats: StudyStats | null
  loading: boolean
  error: { message: string; retry: () => void; dismiss?: () => void } | null
  onRefresh: () => void
  /** True while a refresh is in flight: the icon button spins and disables. */
  refreshing?: boolean
}

/** The grid only needs the column count; each cell carries the rest. */
type HeatGridStyle = CSSProperties & { '--p2c-heat-cols': number }

/** `'1'` means collapsed; any other/missing value means the full board. */
const STATS_COLLAPSED_KEY = 'pdf2card.stats.collapsed.v1'

const EMPTY_COPY = '近 30 天还没有阅读记录。打开一本书读上几分钟，这里就会出现。'
const LEVEL_SWATCHES: readonly number[] = [0, 1, 2, 3, HEAT_LEVELS]

/**
 * The preference is cosmetic, so a blocked or corrupt storage just falls back
 * to the full board instead of failing the render.
 */
function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STATS_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    if (collapsed) window.localStorage.setItem(STATS_COLLAPSED_KEY, '1')
    else window.localStorage.removeItem(STATS_COLLAPSED_KEY)
  } catch {
    // The toggle still works for this session; only the preference is lost.
  }
}

/** Tooltip and accessible name for one day; placeholders return null. */
function cellLabel(cell: HeatCell): string | null {
  if (cell.day === null || cell.key === null) return null
  const date = formatDayLabel(cell.key)
  if (cell.level === 0) return `${date} · 没有阅读`
  const parts = [
    `读了 ${formatStatsDuration(cell.day.readingSeconds)}`,
    `${cell.day.cards} 张卡`,
    `${cell.day.books.length} 本书`,
  ]
  // The today cell leads with 今天 so the outline and the tooltip agree.
  return cell.isToday ? `今天 · ${date} · ${parts.join(' · ')}` : `${date} · ${parts.join(' · ')}`
}

/**
 * One line for the collapsed board: today's figures plus the window total and
 * the streak when there is one. Narrow panes ellipsis the tail with CSS.
 */
function summaryOf(stats: StudyStats): string {
  if (stats.totals.activeDays === 0) return '近 30 天还没有阅读记录'
  const today = stats.today
  const parts = [
    today.readingSeconds > 0 ? `今日 ${formatStatsDuration(today.readingSeconds)}` : '今天还没读',
    `${today.cards} 张卡`,
    `30 天 ${formatStatsDuration(stats.totals.readingSeconds)}`,
  ]
  if (stats.streak > 0) parts.push(`连续 ${stats.streak} 天`)
  return parts.join(' · ')
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <li className="p2c-stats-tile">
      <span className="p2c-stats-tile-label">{label}</span>
      <span className="p2c-stats-tile-value">{value}</span>
    </li>
  )
}

function Heatmap({ stats }: { stats: StudyStats }) {
  const grid = heatGrid(stats.days, stats.today.day)
  const columns = grid.columns.length
  if (columns === 0) return null
  const style: HeatGridStyle = { '--p2c-heat-cols': columns }

  return (
    <div className="p2c-heat" style={style}>
      <div className="p2c-heat-body">
        <div className="p2c-heat-weekdays" aria-hidden="true">
          {grid.weekdayLabels.map((label, index) => (
            <span key={index}>{label}</span>
          ))}
        </div>
        <div
          className="p2c-heat-grid"
          role="group"
          aria-label={`近 30 天阅读热区，${columns} 列，颜色越深读得越多`}
        >
          {Array.from({ length: grid.weekdayLabels.length }, (_unusedRow, row) => (
            grid.columns.map((column, columnIndex) => {
              const cell = column[row]
              if (cell === undefined) return null
              const label = cellLabel(cell)
              if (label === null) {
                return (
                  <span
                    className="p2c-heat-cell is-out"
                    key={`${columnIndex}-${row}`}
                    aria-hidden="true"
                  />
                )
              }
              return (
                <span
                  className={`p2c-heat-cell is-${cell.level}${cell.isToday ? ' is-today' : ''}`}
                  key={`${columnIndex}-${row}`}
                  title={label}
                  aria-label={label}
                />
              )
            })
          ))}
        </div>
      </div>
      <div className="p2c-heat-legend" aria-hidden="true">
        <span>少</span>
        {LEVEL_SWATCHES.map(level => (
          <span className={`p2c-heat-swatch is-${level}`} key={level} />
        ))}
        <span>多</span>
      </div>
    </div>
  )
}

function Totals({ stats }: { stats: StudyStats }) {
  const totals = stats.totals
  return (
    <p className="p2c-stats-totals">
      近 30 天 <strong>{formatStatsDuration(totals.readingSeconds)}</strong>
      {' · '}<strong>{totals.cards}</strong> 张卡
      {' · '}<strong>{totals.books}</strong> 本书
      {' · '}活跃 <strong>{totals.activeDays}</strong> 天
      {stats.streak > 0 && <> · 连续 <strong>{stats.streak}</strong> 天</>}
    </p>
  )
}

export function StatsBoard({ stats, loading, error, onRefresh, refreshing = false }: StatsBoardProps) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const empty = stats !== null && stats.totals.activeDays === 0
  const showEmpty = stats === null
    ? (!loading && error === null)
    : empty

  const toggle = useCallback((): void => {
    setCollapsed((current) => {
      const next = !current
      writeCollapsed(next)
      return next
    })
  }, [])

  // While collapsed the header carries the numbers; before the first read, say
  // so instead of leaving an empty title row next to the spinner.
  const summary = collapsed
    ? stats !== null
      ? summaryOf(stats)
      : loading
        ? '统计读取中…'
        : showEmpty ? '近 30 天还没有阅读记录' : null
    : null

  return (
    <section
      className={`p2c-stats${collapsed ? ' is-collapsed' : ''}`}
      aria-labelledby="p2c-stats-title"
    >
      <header className="p2c-stats-head">
        <h3 className="p2c-stats-title" id="p2c-stats-title">
          <button
            type="button"
            className="p2c-stats-toggle"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-controls="p2c-stats-body"
            aria-label={collapsed ? '展开学习统计' : '收起学习统计'}
            title={collapsed ? '展开学习统计' : '收起学习统计'}
          >
            <ChevronDownIcon size={13} className="p2c-stats-chevron" />
            <span>学习统计</span>
          </button>
        </h3>
        <span className="p2c-stats-window">近 30 天</span>
        {summary !== null && (
          <span className="p2c-stats-summary" title={summary}>{summary}</span>
        )}
        <button
          type="button"
          className={`p2c-icon-btn p2c-stats-refresh${refreshing ? ' is-spinning' : ''}`}
          onClick={onRefresh}
          disabled={loading || refreshing}
          aria-label={refreshing ? '正在刷新统计' : '刷新统计'}
          title="刷新统计"
        >
          <RefreshIcon size={14} />
        </button>
      </header>

      {error !== null && (
        <div className="p2c-stats-error" role="alert">
          <span className="p2c-stats-error-text">{error.message}</span>
          <span className="p2c-stats-error-actions">
            <button type="button" className="p2c-text-btn" onClick={error.retry}>重试</button>
            {error.dismiss !== undefined && (
              <button
                type="button"
                className="p2c-text-btn"
                onClick={error.dismiss}
                aria-label="关闭统计提示"
              >
                关闭
              </button>
            )}
          </span>
        </div>
      )}

      <div className="p2c-stats-body" id="p2c-stats-body" hidden={collapsed}>
        {stats !== null && !empty && (
          <>
            <ul className="p2c-stats-tiles" aria-label="今日学习">
              <Tile label="今日阅读" value={formatStatsDuration(stats.today.readingSeconds)} />
              <Tile label="今日卡片" value={`${stats.today.cards} 张`} />
              <Tile label="今日书目" value={`${stats.today.books.length} 本`} />
            </ul>
            <Heatmap stats={stats} />
            <Totals stats={stats} />
          </>
        )}

        {loading && stats === null && (
          <p className="p2c-stats-loading" role="status">正在读取近 30 天的统计…</p>
        )}

        {showEmpty && <p className="p2c-stats-empty">{EMPTY_COPY}</p>}
      </div>
    </section>
  )
}
