/**
 * Inline SVG glyphs only: the plugin ships no font, sprite, or remote asset and
 * the preview must render offline exactly as the app does.
 */
import type { ReactNode } from 'react'
import type { IconProps } from './contract.ts'

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function Glyph({
  size = 16,
  className,
  children,
  filled = false,
}: IconProps & { children: ReactNode; filled?: boolean }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...(filled ? { fill: 'currentColor' } : STROKE)}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** Shelf mark used by the guide entry and the header entry. */
export function ShelfIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M12 6.4C10.3 5 8 4.5 5.4 4.8c-.5 0-.9.5-.9 1v11.1c0 .6.5 1 1.1.9 2.4-.2 4.6.3 6.4 1.6 1.8-1.3 4-1.8 6.4-1.6.6.1 1.1-.3 1.1-.9V5.8c0-.5-.4-1-.9-1C16 4.5 13.7 5 12 6.4Z" />
      <path d="M12 6.4v12.7" />
    </Glyph>
  )
}

export function BackIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M15 5l-7 7 7 7" />
    </Glyph>
  )
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M14.5 6.5 9 12l5.5 5.5" />
    </Glyph>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />
    </Glyph>
  )
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    </Glyph>
  )
}

export function UploadIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M12 15V4.5" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M4.5 15.5v2.2a1.8 1.8 0 0 0 1.8 1.8h11.4a1.8 1.8 0 0 0 1.8-1.8v-2.2" />
    </Glyph>
  )
}

export function TrashIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7" />
      <path d="M6.5 7l.8 11.2c0 .5.4.8.9.8h7.6c.5 0 .9-.3.9-.8L17.5 7" />
      <path d="M10 10.5v5M14 10.5v5" />
    </Glyph>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </Glyph>
  )
}

export function AlertIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M12 4.5 2.9 20h18.2L12 4.5Z" />
      <path d="M12 10v4.4" />
      <circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none" />
    </Glyph>
  )
}

export function CardIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect x="4.2" y="6.2" width="12.4" height="14.2" rx="1.8" />
      <path d="M8 4.2h9.8a2 2 0 0 1 2 2v11.4" />
      <path d="M7.6 10.6h5.6M7.6 14h3.8" />
    </Glyph>
  )
}

export function TextIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M5 5.5h14M5 10h14M5 14.5h9.5M5 19h11.5" />
    </Glyph>
  )
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M4.5 12h14" />
      <path d="m13.5 7 5 5-5 5" />
    </Glyph>
  )
}

export function BookIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M4.8 5.6c0-.6.5-1.1 1.1-1.1H9v15H5.9c-.6 0-1.1-.5-1.1-1.1V5.6Z" />
      <path d="M9 4.5h4.5v15H9" />
      <path d="M13.5 6.2 17 5.1c.6-.2 1.2.2 1.2.8l2.1 11.3c.1.6-.3 1.2-.9 1.3l-5.9 1.4" />
    </Glyph>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="m5 12.5 4.2 4.2L19 6.8" />
    </Glyph>
  )
}

/** Study statistics mark: three rising bars over a baseline. */
export function StatsIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M4.4 19.6h15.2" />
      <path d="M8 19.6v-4.9" />
      <path d="M12 19.6V9.8" />
      <path d="M16 19.6V6.2" />
    </Glyph>
  )
}

/** Refresh action for the stats board: a nearly closed loop with two heads. */
export function RefreshIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M5.4 10.4a7.1 7.1 0 0 1 12-3.6" />
      <path d="M17.2 3.6v3.6h-3.6" />
      <path d="M18.6 13.6a7.1 7.1 0 0 1-12 3.6" />
      <path d="M6.8 20.4v-3.6h3.6" />
    </Glyph>
  )
}

/** Background generation task list. */
export function TaskIcon(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M5 6.5h14M5 11h9.5M5 15.5h6" />
      <circle cx="16.5" cy="16.4" r="3.3" />
      <path d="M16.5 14.8v1.8l1.2.8" />
    </Glyph>
  )
}
