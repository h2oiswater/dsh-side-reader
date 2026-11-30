/**
 * The conversation header entry point.
 *
 * A compact book glyph beside the header's other utilities; the right Sidebar
 * guide entry remains the fallback entry point when the header is not shown.
 */
import { meta } from '../../../locale/zh.json'
import { ShelfIcon } from '../icons.tsx'
import { usePluginStyles } from '../styles.ts'

export interface OpenBookshelfButtonProps {
  open?: () => void
}

export function OpenBookshelfButton({ open }: OpenBookshelfButtonProps) {
  usePluginStyles()
  return (
    <button
      type="button"
      className="p2c-header-trigger"
      onClick={() => { open?.() }}
      aria-label={meta.title}
      title={meta.title}
    >
      <ShelfIcon size={16} />
    </button>
  )
}
