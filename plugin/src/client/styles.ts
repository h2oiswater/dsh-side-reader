/**
 * The plugin's whole stylesheet, injected once as
 * `<style data-plugin="dsh-pdf2card">`.
 *
 * No CSS file: the esbuild config has no CSS pipeline. Every color comes from
 * DSH alias tokens with a fallback, so the same stylesheet renders inside the
 * app's light/dark themes and on the bare preview page. The reading surface
 * adds its own "warm paper + ink" layer on top of those tokens; the green
 * accent marks actions, never body text.
 */
import { useEffect } from 'react'

export const pdf2cardCss = `
.p2c-root,
.p2c-header-trigger {
  --p2c-ink: var(--dsw-alias-label-primary, #1f2328);
  --p2c-ink-soft: var(--dsw-alias-label-secondary, #57606a);
  --p2c-ink-faint: var(--dsw-alias-label-tertiary, #8c959f);
  --p2c-line: var(--dsw-alias-border-l1, rgba(31, 35, 40, 0.10));
  --p2c-line-strong: var(--dsw-alias-border-l2, rgba(31, 35, 40, 0.18));
  --p2c-surface: var(--dsw-alias-bg-layer-1, #ffffff);
  --p2c-surface-2: var(--dsw-alias-bg-layer-2, #f6f8fa);
  --p2c-surface-3: var(--dsw-alias-bg-layer-3, #eef1f4);
  --p2c-hover: var(--dsw-alias-interactive-bg-hover, rgba(31, 35, 40, 0.06));
  --p2c-accent: #2f6b4f;
  --p2c-accent-hover: color-mix(in srgb, #2f6b4f 86%, #000000);
  --p2c-accent-contrast: #fbfffc;
  --p2c-accent-soft: color-mix(in srgb, #2f6b4f 11%, transparent);
  --p2c-danger: var(--dsw-alias-state-error-primary, #cf222e);
  --p2c-danger-soft: color-mix(in srgb, var(--dsw-alias-state-error-primary, #cf222e) 9%, transparent);
  --p2c-warn: #a16207;
  --p2c-warn-soft: color-mix(in srgb, #a16207 9%, transparent);
  --p2c-paper: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #ffffff) 90%, #f1e4c8);
  --p2c-paper-hi: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #ffffff) 96%, #fffdf4);
  --p2c-paper-deep: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #ffffff) 82%, #e7d4ae);
  --p2c-paper-edge: color-mix(in srgb, #6b5836 14%, transparent);
  --p2c-sans: var(--dsh-font-family-text, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  --p2c-serif: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", serif;
  --p2c-reading: Georgia, "Times New Roman", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  /*
   * Reading surface only. Deliberately softer than the DSH label tokens:
   * near-black on pure white is harsh for long-form text, especially at night.
   */
  --p2c-read-serif: "Iowan Old Style", "Palatino Linotype", Palatino, "New York", ui-serif, "Charter", "Source Serif 4", "Source Serif Pro", "Noto Serif", Georgia, "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", serif;
  --p2c-read-paper: #f7f1e3;
  --p2c-read-paper-hi: #fbf7ee;
  --p2c-read-paper-deep: #efe6d2;
  --p2c-read-ink: #3a352c;
  --p2c-read-ink-strong: #26231d;
  --p2c-read-ink-soft: #5d5546;
  --p2c-read-faint: #877d6c;
  --p2c-read-line: rgba(88, 74, 50, 0.14);
  --p2c-read-edge: rgba(88, 74, 50, 0.18);
  --p2c-read-shadow: 0 1px 1px rgba(77, 62, 36, 0.04), 0 14px 38px rgba(77, 62, 36, 0.07);
  --p2c-mono: var(--dsh-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  --p2c-radius: var(--dsw-radius-md, 8px);
  --p2c-radius-lg: var(--dsw-radius-lg, 12px);
}

body[data-ds-dark-theme] .p2c-root,
body[data-ds-dark-theme] .p2c-header-trigger {
  --p2c-accent: #91c8aa;
  --p2c-accent-hover: color-mix(in srgb, #91c8aa 84%, #ffffff);
  --p2c-accent-contrast: #101713;
  --p2c-accent-soft: color-mix(in srgb, #91c8aa 14%, transparent);
  --p2c-warn: #e0b15a;
  --p2c-warn-soft: color-mix(in srgb, #e0b15a 11%, transparent);
  --p2c-paper: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #1b1f24) 90%, #d8bd8b);
  --p2c-paper-hi: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #1b1f24) 95%, #f0e2c6);
  --p2c-paper-deep: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #1b1f24) 82%, #cbb184);
  --p2c-paper-edge: color-mix(in srgb, #e8d3a7 12%, transparent);
  /* Warm charcoal instead of pure black; ink stays below maximum contrast. */
  --p2c-read-paper: #201e1a;
  --p2c-read-paper-hi: #272420;
  --p2c-read-paper-deep: #191714;
  --p2c-read-ink: #d0c9bc;
  --p2c-read-ink-strong: #e9e2d5;
  --p2c-read-ink-soft: #b3aa9a;
  --p2c-read-faint: #9a9080;
  --p2c-read-line: rgba(232, 220, 199, 0.14);
  --p2c-read-edge: rgba(232, 220, 199, 0.18);
  --p2c-read-shadow: 0 1px 1px rgba(0, 0, 0, 0.24), 0 16px 38px rgba(0, 0, 0, 0.30);
}

.p2c-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  container-type: inline-size;
  container-name: pdf2card;
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--p2c-ink);
  font-family: var(--p2c-sans);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

.p2c-root *,
.p2c-root *::before,
.p2c-root *::after {
  box-sizing: border-box;
}

.p2c-root button,
.p2c-root select {
  font-family: inherit;
  color: inherit;
}

.p2c-root button {
  -webkit-tap-highlight-color: transparent;
}

.p2c-root :focus-visible,
.p2c-header-trigger:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, #2f6b4f);
  outline-offset: 2px;
}

.p2c-root .p2c-scroll {
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, rgba(31, 35, 40, 0.24)) transparent;
}

/* ---------------------------------------------------------------- header */

.p2c-header-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--p2c-ink-faint);
  cursor: pointer;
  transition: color 140ms ease, background-color 140ms ease;
}

@media (hover: hover) {
  .p2c-header-trigger:hover {
    color: var(--p2c-ink-soft);
    background: var(--p2c-hover);
  }
}

.p2c-header-trigger:active {
  background: var(--dsw-alias-interactive-bg-active, var(--p2c-hover));
}

/* The glyph keeps the header cluster's 28px rhythm; the hit area reaches 32px. */
.p2c-header-trigger::after {
  content: "";
  position: absolute;
  inset: -2px;
  border-radius: 999px;
}

/* ---------------------------------------------------------------- shelf */

.p2c-shelf {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
}

.p2c-shelf-head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 13px 14px 11px;
  border-bottom: 0.5px solid var(--p2c-line);
  background: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 88%, transparent);
}

.p2c-shelf-heading {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.p2c-shelf-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: 0.01em;
  white-space: nowrap;
}

.p2c-count {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 7px;
  border: 1px solid var(--p2c-line);
  border-radius: 999px;
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p2c-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  padding: 0 11px;
  border: 0;
  border-radius: var(--p2c-radius);
  background: transparent;
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, opacity 140ms ease;
}

@media (hover: hover) {
  .p2c-btn:hover {
    background: var(--p2c-hover);
    color: var(--p2c-ink);
  }
}

.p2c-btn:active {
  background: var(--dsw-alias-interactive-bg-active, var(--p2c-hover));
}

.p2c-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.p2c-btn-primary {
  background: var(--p2c-accent);
  color: var(--p2c-accent-contrast);
  box-shadow: 0 1px 1px color-mix(in srgb, #14311f 22%, transparent);
}

@media (hover: hover) {
  .p2c-btn-primary:hover {
    background: var(--p2c-accent-hover);
    color: var(--p2c-accent-contrast);
  }
}

.p2c-btn-primary:active {
  background: var(--p2c-accent-hover);
}

.p2c-icon-btn {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: var(--p2c-radius);
  background: transparent;
  color: var(--p2c-ink-soft);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, opacity 140ms ease;
}

@media (hover: hover) {
  .p2c-icon-btn:hover:not(:disabled) {
    background: var(--p2c-hover);
    color: var(--p2c-ink);
  }
}

.p2c-icon-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.p2c-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.p2c-shelf-notice {
  flex: none;
  margin: 9px 12px 0;
}

.p2c-banner {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid var(--p2c-line);
  border-radius: 10px;
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-soft);
  font-size: 11.5px;
  line-height: 1.5;
}

.p2c-banner > svg {
  flex: none;
  margin-top: 1px;
}

.p2c-banner-error {
  border-color: color-mix(in srgb, var(--p2c-danger) 32%, transparent);
  background: var(--p2c-danger-soft);
  color: var(--p2c-ink);
}

.p2c-banner-error > svg {
  color: var(--p2c-danger);
}

.p2c-banner-body {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.p2c-banner-actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.p2c-text-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--p2c-accent);
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
}

@media (hover: hover) {
  .p2c-text-btn:hover {
    background: var(--p2c-accent-soft);
  }
}

.p2c-shelf-scroll {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  min-height: 0;
  padding: 10px 12px 22px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.p2c-import-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 12px;
  border: 1px solid color-mix(in srgb, var(--p2c-accent) 24%, transparent);
  border-radius: var(--p2c-radius-lg);
  background: var(--p2c-accent-soft);
  color: var(--p2c-ink);
  font-size: 11.5px;
  line-height: 1.5;
}

.p2c-import-banner strong {
  display: block;
  font-size: 12px;
  font-weight: 600;
}

.p2c-import-banner span {
  color: var(--p2c-ink-soft);
}

.p2c-import-track {
  position: relative;
  height: 3px;
  margin-top: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p2c-accent) 18%, transparent);
}

.p2c-import-track::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 42%;
  border-radius: inherit;
  background: var(--p2c-accent);
  animation: p2c-indeterminate 1.25s ease-in-out infinite;
}

.p2c-spinner {
  display: inline-block;
  flex: none;
  width: 14px;
  height: 14px;
  border: 1.5px solid color-mix(in srgb, var(--p2c-accent) 28%, transparent);
  border-top-color: var(--p2c-accent);
  border-radius: 50%;
  animation: p2c-spin 720ms linear infinite;
}

.p2c-book-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.p2c-book {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 10px;
  border: 1px solid var(--p2c-line);
  border-radius: var(--p2c-radius-lg);
  background: var(--p2c-surface);
  transition: border-color 140ms ease, background-color 140ms ease, transform 140ms ease;
}

@media (hover: hover) {
  .p2c-book:hover {
    border-color: var(--p2c-line-strong);
    background: color-mix(in srgb, var(--p2c-surface) 70%, var(--p2c-surface-2));
  }
}

.p2c-book-row {
  display: flex;
  align-items: stretch;
  gap: 10px;
  min-width: 0;
}

.p2c-book-open {
  display: flex;
  flex: 1 1 auto;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.p2c-book-open:disabled {
  cursor: default;
}

.p2c-cover {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 60px;
  overflow: hidden;
  border-radius: 5px;
  color: rgba(255, 255, 255, 0.94);
  font-family: var(--p2c-serif);
  font-size: 20px;
  font-weight: 600;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16), 0 2px 5px rgba(18, 26, 20, 0.24);
}

.p2c-cover::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 5px;
  width: 1px;
  background: rgba(255, 255, 255, 0.24);
}

.p2c-cover::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, rgba(255, 255, 255, 0.16), transparent 42%);
  pointer-events: none;
}

.p2c-book-main {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 1px 40px 0 0;
}

.p2c-book-title {
  display: -webkit-box;
  overflow: hidden;
  margin: 0;
  color: var(--p2c-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: 0.005em;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.p2c-book-author {
  overflow: hidden;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p2c-book-opening {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.p2c-book-meta {
  margin-top: 1px;
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
}

.p2c-book-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  min-width: 0;
}

.p2c-book-progress {
  display: inline-flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.p2c-progress-track {
  position: relative;
  display: block;
  flex: 0 1 52px;
  width: 52px;
  min-width: 28px;
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--p2c-surface-3);
}

.p2c-progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--p2c-accent);
}

.p2c-progress-label {
  color: var(--p2c-ink-soft);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p2c-progress-label.is-idle {
  color: var(--p2c-ink-faint);
}

.p2c-book-date {
  flex: none;
  margin-left: auto;
  color: var(--p2c-ink-faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p2c-book-delete {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 32px;
  height: 32px;
  color: var(--p2c-ink-faint);
  opacity: 0.72;
}

.p2c-book-delete:disabled {
  opacity: 0.32;
}

.p2c-book.is-confirming {
  border-color: color-mix(in srgb, var(--p2c-danger) 30%, var(--p2c-line));
}

.p2c-delete-confirm {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 9px;
  padding-top: 9px;
  border-top: 1px dashed var(--p2c-line);
}

.p2c-delete-confirm-text {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  line-height: 1.45;
}

.p2c-delete-confirm-text strong {
  color: var(--p2c-ink);
  font-weight: 600;
}

.p2c-delete-actions {
  display: flex;
  flex: none;
  gap: 4px;
}

.p2c-danger-btn {
  color: var(--p2c-danger);
}

@media (hover: hover) {
  .p2c-danger-btn:hover {
    background: var(--p2c-danger-soft);
    color: var(--p2c-danger);
  }
}

.p2c-book.is-busy {
  opacity: 0.62;
}

.p2c-dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 24px 16px;
  border: 1.5px dashed var(--p2c-line-strong);
  border-radius: 14px;
  background: color-mix(in srgb, var(--p2c-surface) 45%, transparent);
  color: var(--p2c-ink-soft);
  text-align: center;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

@media (hover: hover) {
  .p2c-dropzone:hover {
    border-color: color-mix(in srgb, var(--p2c-accent) 55%, var(--p2c-line-strong));
    background: var(--p2c-accent-soft);
  }
}

.p2c-dropzone.is-drag {
  border-color: var(--p2c-accent);
  background: var(--p2c-accent-soft);
}

.p2c-dropzone:disabled {
  opacity: 0.6;
  cursor: default;
}

.p2c-drop-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-drop-title {
  color: var(--p2c-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}

.p2c-drop-note {
  max-width: 24em;
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  line-height: 1.6;
}

.p2c-dropzone-compact {
  flex-direction: row;
  justify-content: center;
  padding: 13px 12px;
  border-width: 1px;
  border-radius: var(--p2c-radius-lg);
  text-align: left;
}

.p2c-dropzone-compact .p2c-drop-icon {
  width: 30px;
  height: 30px;
}

.p2c-dropzone-compact .p2c-drop-title {
  font-size: 11.5px;
  font-weight: 500;
}

.p2c-dropzone-compact .p2c-drop-note {
  margin-left: auto;
  font-size: 9.5px;
  white-space: nowrap;
}

.p2c-empty {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding: 20px 16px 40px;
  min-height: 0;
  /* The stats board can take most of the pane on an empty shelf, so the empty
     state scrolls its own content instead of overlapping the board. "safe"
     centering falls back to the top when the content cannot fit. */
  justify-content: safe center;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.p2c-empty-intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  text-align: center;
}

.p2c-empty-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  margin-bottom: 3px;
  border: 1px solid color-mix(in srgb, var(--p2c-accent) 18%, var(--p2c-line));
  border-radius: 14px;
  background:
    radial-gradient(120% 120% at 30% 0%, color-mix(in srgb, var(--p2c-paper-hi) 90%, transparent), transparent 70%),
    var(--p2c-accent-soft);
  color: var(--p2c-accent);
  box-shadow: 0 6px 14px -12px color-mix(in srgb, #2f4a37 60%, transparent);
}

.p2c-empty-title {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 14px;
  font-weight: 600;
}

.p2c-empty-note {
  max-width: 25em;
  color: var(--p2c-ink-faint);
  font-size: 11px;
  line-height: 1.65;
}

.p2c-shelf-foot {
  margin-top: auto;
  padding: 10px 2px 0;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.5;
  text-align: center;
}

.p2c-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.p2c-skeleton-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--p2c-line);
  border-radius: var(--p2c-radius-lg);
  background: var(--p2c-surface);
}

.p2c-skeleton-cover {
  flex: none;
  width: 44px;
  height: 60px;
  border-radius: 5px;
  background: var(--p2c-surface-3);
}

.p2c-skeleton-lines {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 7px;
  padding-top: 3px;
}

.p2c-skeleton-line {
  height: 8px;
  border-radius: 999px;
  background: var(--p2c-surface-3);
}

.p2c-skeleton-line.is-title {
  width: 72%;
}

.p2c-skeleton-line.is-author {
  width: 46%;
}

.p2c-skeleton-line.is-meta {
  width: 58%;
  height: 6px;
}

.p2c-skeleton-cover,
.p2c-skeleton-line {
  background-image: linear-gradient(100deg, transparent 20%, color-mix(in srgb, var(--dsw-alias-bg-layer-3, #eef1f4) 72%, #ffffff) 40%, transparent 60%);
  background-size: 220% 100%;
  animation: p2c-shimmer 1.5s ease infinite;
}

.p2c-error-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 9px;
  padding: 28px 20px 44px;
  text-align: center;
}

.p2c-error-icon {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: var(--p2c-danger-soft);
  color: var(--p2c-danger);
}

.p2c-error-title {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 13px;
  font-weight: 600;
}

.p2c-error-detail {
  max-width: 26em;
  margin: 0;
  color: var(--p2c-ink-faint);
  font-size: 11px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

/* ---------------------------------------------------------------- reader */

.p2c-reader {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.p2c-reader-toolbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 3px;
  min-width: 0;
  padding: 7px 9px;
  border-bottom: 0.5px solid var(--p2c-line);
  background: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 86%, transparent);
  backdrop-filter: blur(10px);
}

.p2c-reader-heading {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  padding: 0 3px;
}

.p2c-reader-title {
  overflow: hidden;
  color: var(--p2c-ink);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p2c-reader-subtitle {
  overflow: hidden;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p2c-segment {
  display: flex;
  flex: none;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--p2c-line);
  border-radius: 9px;
  background: var(--p2c-surface-2);
}

.p2c-segment button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 46px;
  min-height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--p2c-ink-faint);
  font-size: 11px;
  font-weight: 550;
  line-height: 1;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
}

.p2c-segment button[aria-pressed="true"] {
  background: var(--p2c-surface);
  color: var(--p2c-ink);
  box-shadow: 0 1px 2px color-mix(in srgb, #1f2328 10%, transparent);
}

/* Task entry: reader toolbar and shelf header share the same trigger. */
.p2c-task-trigger {
  position: relative;
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: var(--p2c-radius);
  background: transparent;
  color: var(--p2c-ink-faint);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

@media (hover: hover) {
  .p2c-task-trigger:hover {
    background: var(--p2c-hover);
    color: var(--p2c-ink);
  }
}

.p2c-task-trigger.is-running {
  color: var(--p2c-accent);
}

.p2c-task-badge {
  position: absolute;
  top: 2px;
  right: 1px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 13px;
  height: 13px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--p2c-accent);
  color: var(--p2c-accent-contrast);
  font-size: 8px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  box-shadow: 0 0 0 2px var(--p2c-surface);
}

.p2c-task-count {
  position: absolute;
  right: 2px;
  bottom: 2px;
  color: var(--p2c-ink-faint);
  font-size: 8px;
  font-weight: 650;
  line-height: 1;
}

.p2c-shelf-task {
  margin-left: -2px;
}

.p2c-shelf-task.is-running {
  background: var(--p2c-accent-soft);
}

.p2c-reader-taskline {
  display: flex;
  flex: none;
  align-items: center;
  gap: 7px;
  width: calc(100% - 20px);
  min-height: 32px;
  margin: 8px 10px 0;
  padding: 6px 9px;
  border: 1px solid color-mix(in srgb, var(--p2c-accent) 24%, var(--p2c-line));
  border-radius: 9px;
  background: var(--p2c-accent-soft);
  color: var(--p2c-ink-soft);
  font-size: 10.5px;
  text-align: left;
  cursor: pointer;
}

.p2c-reader-taskline .p2c-spinner {
  width: 12px;
  height: 12px;
}

.p2c-reader-taskline-text {
  flex: 1 1 auto;
  min-width: 0;
}

.p2c-reader-taskline-link {
  flex: none;
  color: var(--p2c-accent);
  font-weight: 650;
}

.p2c-chapterbar {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding: 7px 9px;
  border-bottom: 0.5px solid var(--p2c-line);
  background: var(--dsw-alias-bg-base, #ffffff);
}

.p2c-select-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
}

.p2c-select-wrap > svg {
  position: absolute;
  top: 50%;
  right: 8px;
  color: var(--p2c-ink-faint);
  pointer-events: none;
  transform: translateY(-50%);
}

.p2c-chapter-select {
  width: 100%;
  height: 32px;
  padding: 0 26px 0 9px;
  overflow: hidden;
  border: 1px solid var(--p2c-line);
  border-radius: var(--p2c-radius);
  background: var(--p2c-surface-2);
  color: var(--p2c-ink);
  font-size: 11px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
  appearance: none;
  cursor: pointer;
}

.p2c-reader-note {
  display: flex;
  flex: none;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 5px 7px;
  margin: 8px 10px 0;
  padding: 8px 9px;
  border: 1px solid color-mix(in srgb, var(--p2c-warn) 28%, transparent);
  border-radius: 9px;
  background: var(--p2c-warn-soft);
  color: var(--p2c-ink-soft);
  font-size: 10.5px;
  line-height: 1.55;
}

.p2c-reader-note > svg {
  flex: none;
  margin-top: 1px;
  color: var(--p2c-warn);
}

.p2c-reader-note-text {
  flex: 1 1 12em;
  min-width: 0;
}

.p2c-reader-note-warnings {
  display: block;
  margin-top: 2px;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
}

.p2c-reader-note .p2c-text-btn {
  margin-left: auto;
  min-height: 32px;
  padding: 0 4px;
  color: var(--p2c-warn);
}

.p2c-reader-scroll {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding: 12px 12px 30px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The reading pane sits on a warm, low-glare tint instead of pure white. */
.p2c-reader-scroll.is-original {
  padding-top: 14px;
  background: color-mix(in srgb, var(--p2c-read-paper) 30%, var(--p2c-surface-2));
}

/* ----------------------------------------------------------------- cards */

.p2c-cards {
  display: flex;
  flex-direction: column;
  gap: 11px;
  width: 100%;
  max-width: 35rem;
  min-width: 0;
  margin: 0 auto;
}

.p2c-cards-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 2px;
  color: var(--p2c-ink-faint);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}

.p2c-cards-meta strong {
  color: var(--p2c-ink-soft);
  font-weight: 600;
}

.p2c-paper-card {
  position: relative;
  padding: 18px 17px 14px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--p2c-paper-edge) 80%, var(--p2c-line));
  border-radius: 15px;
  background:
    radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, var(--p2c-paper-hi) 75%, transparent), transparent 55%),
    linear-gradient(178deg, var(--p2c-paper-hi), var(--p2c-paper));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.4),
    0 1px 2px color-mix(in srgb, #4a3b22 8%, transparent),
    0 16px 30px -26px color-mix(in srgb, #3a2c15 55%, transparent);
  outline: none;
}

.p2c-paper-card::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background-image: repeating-linear-gradient(0deg, transparent 0, transparent 31px, color-mix(in srgb, #8a7448 6%, transparent) 31px, color-mix(in srgb, #8a7448 6%, transparent) 32px);
  opacity: 0.5;
  pointer-events: none;
}

.p2c-paper-card:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, #2f6b4f);
  outline-offset: 2px;
}

.p2c-card-topline {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.p2c-section-label {
  overflow: hidden;
  color: var(--p2c-accent);
  font-size: 9.5px;
  font-weight: 650;
  letter-spacing: 0.09em;
  line-height: 1.4;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.p2c-card-index {
  flex: none;
  margin-left: auto;
  color: var(--p2c-ink-faint);
  font-family: var(--p2c-mono);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.03em;
}

.p2c-card-front {
  position: relative;
  z-index: 1;
  margin: 9px 0 13px;
  color: var(--p2c-ink);
  font-family: var(--p2c-sans);
  font-size: 19px;
  font-weight: 650;
  line-height: 1.38;
  letter-spacing: -0.012em;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.p2c-card-back {
  position: relative;
  z-index: 1;
  padding: 1px 0 1px 11px;
  border-left: 2px solid var(--p2c-accent);
}

.p2c-card-back-label {
  display: block;
  margin-bottom: 3px;
  color: var(--p2c-accent);
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.12em;
  line-height: 1.4;
}

.p2c-card-back p {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.62;
  overflow-wrap: break-word;
}

.p2c-excerpt {
  position: relative;
  z-index: 1;
  margin: 14px 0 0;
  padding: 10px 11px 9px 17px;
  border: 0;
  border-radius: 9px;
  background: color-mix(in srgb, var(--p2c-paper-deep) 34%, transparent);
  color: var(--p2c-ink-soft);
  font-size: 11.5px;
  line-height: 1.68;
}

.p2c-excerpt::before {
  content: "“";
  position: absolute;
  top: 3px;
  left: 6px;
  color: color-mix(in srgb, var(--p2c-accent) 55%, transparent);
  font-family: var(--p2c-serif);
  font-size: 26px;
  line-height: 1;
}

.p2c-excerpt p {
  margin: 0;
  overflow-wrap: break-word;
}

.p2c-page-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 7px;
}

.p2c-page-pill {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 1px solid color-mix(in srgb, var(--p2c-line) 80%, var(--p2c-paper-deep));
  border-radius: 999px;
  background: color-mix(in srgb, var(--p2c-surface) 60%, transparent);
  color: var(--p2c-ink-soft);
  font-family: var(--p2c-mono);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p2c-card-actions {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  margin-top: 8px;
}

.p2c-card-actions .p2c-text-btn {
  color: var(--p2c-accent);
  font-size: 10.5px;
}

.p2c-card-nav {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.p2c-card-nav .p2c-nav-btn {
  display: inline-flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 36px;
  border: 1px solid var(--p2c-line);
  border-radius: 9px;
  background: var(--p2c-surface);
  color: var(--p2c-ink-soft);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;
}

@media (hover: hover) {
  .p2c-card-nav .p2c-nav-btn:hover:not(:disabled) {
    border-color: var(--p2c-line-strong);
    background: var(--p2c-surface-2);
    color: var(--p2c-ink);
  }
}

.p2c-card-nav .p2c-nav-btn:disabled {
  opacity: 0.32;
  cursor: default;
}

.p2c-card-counter {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  min-width: 54px;
  color: var(--p2c-ink-faint);
  font-family: var(--p2c-mono);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.p2c-kbd-hint {
  margin: -2px 0 2px;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.5;
  text-align: center;
}

.p2c-kbd-hint kbd {
  display: inline-block;
  min-width: 15px;
  margin: 0 1px;
  padding: 0 3px;
  border: 1px solid var(--p2c-line);
  border-bottom-width: 1.5px;
  border-radius: 4px;
  background: var(--p2c-surface);
  color: var(--p2c-ink-soft);
  font-family: var(--p2c-mono);
  font-size: 9px;
  line-height: 15px;
  text-align: center;
}

.p2c-blank {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 26px 18px;
  border: 1px dashed var(--p2c-line-strong);
  border-radius: 13px;
  background: color-mix(in srgb, var(--p2c-surface) 55%, transparent);
  text-align: center;
}

.p2c-blank-icon {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-faint);
}

.p2c-blank-title {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 12.5px;
  font-weight: 600;
}

.p2c-blank-note {
  max-width: 24em;
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  line-height: 1.6;
}

/* ------------------------------------------------------------ rich cards */

.p2c-rich-card {
  padding: 16px 16px 13px;
}

.p2c-rich-eyebrow {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 7px;
  min-width: 0;
}

.p2c-rich-eyebrow-text {
  min-width: 0;
  color: var(--p2c-accent);
  font-size: 9.5px;
  font-weight: 650;
  letter-spacing: 0.06em;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.p2c-origin-badge,
.p2c-chapter-badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 17px;
  padding: 0 6px;
  border: 1px solid var(--p2c-line);
  border-radius: 999px;
  font-size: 8.5px;
  font-weight: 650;
  letter-spacing: 0.04em;
  line-height: 1;
  white-space: nowrap;
}

.p2c-origin-badge.is-auto {
  border-color: var(--p2c-line);
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-faint);
}

.p2c-origin-badge.is-curated,
.p2c-chapter-badge.is-curated {
  border-color: color-mix(in srgb, var(--p2c-warn) 36%, transparent);
  background: var(--p2c-warn-soft);
  color: var(--p2c-warn);
}

.p2c-origin-badge.is-llm,
.p2c-chapter-badge.is-llm {
  border-color: color-mix(in srgb, var(--p2c-accent) 32%, transparent);
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-nav-chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  height: 17px;
  padding: 0 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--p2c-accent) 9%, transparent);
  color: var(--p2c-ink-soft);
  font-size: 9px;
  font-weight: 550;
  line-height: 1;
  white-space: nowrap;
}

.p2c-rich-eyebrow .p2c-card-index {
  margin-left: auto;
}

.p2c-rich-question {
  position: relative;
  z-index: 1;
  margin: 9px 0 7px;
  color: var(--p2c-ink);
  font-family: var(--p2c-sans);
  font-size: 20px;
  font-weight: 650;
  line-height: 1.35;
  letter-spacing: -0.012em;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.p2c-rich-lead {
  position: relative;
  z-index: 1;
  margin: 0;
  color: var(--p2c-ink-soft);
  font-size: 13px;
  line-height: 1.7;
  overflow-wrap: break-word;
}

/* ------------------------------------------------------------- code card */

.p2c-code {
  position: relative;
  z-index: 1;
  min-width: 0;
  max-width: 100%;
  margin: 13px 0 0;
  overflow: hidden;
  border: 1px solid rgba(214, 235, 220, 0.10);
  border-radius: 11px;
  background: #16241d;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.p2c-code-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
  margin: 0;
  padding: 8px 11px 6px;
  background: #213429;
}

.p2c-code-caption {
  color: #eef7f0;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.p2c-code-source {
  color: #a9c2b1;
  font-family: var(--p2c-mono);
  font-size: 8.5px;
  line-height: 1.45;
  text-align: right;
}

.p2c-code-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 11px 0;
  background: #16241d;
}

.p2c-code-badge,
.p2c-prov-badge {
  display: inline-flex;
  align-items: center;
  height: 15px;
  padding: 0 5px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.08);
  color: #b9cfc2;
  font-family: var(--p2c-mono);
  font-size: 8px;
  letter-spacing: 0.02em;
  line-height: 1;
  white-space: nowrap;
}

.p2c-prov-badge.is-verbatim {
  color: #cfe6d4;
}

.p2c-prov-badge.is-paraphrased {
  color: #e3c58d;
}

.p2c-code-focus {
  background: rgba(145, 200, 170, 0.13);
  color: #cfe6d4;
}

.p2c-code-pre {
  max-width: 100%;
  margin: 0;
  padding: 7px 0 9px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(185, 207, 194, 0.42) transparent;
  background: #16241d;
  color: #e8f4ea;
  font-family: var(--p2c-mono);
  font-size: 11.5px;
  line-height: 1.62;
  tab-size: 2;
}

.p2c-code-pre code {
  font: inherit;
}

/* One block-level row per logical line: no span folding, blank rows kept. */
.p2c-code-line {
  display: block;
  min-height: 1.62em;
  padding: 0 11px;
  white-space: pre;
}

.p2c-code-ln {
  display: inline-block;
  width: 2.1em;
  margin-right: 9px;
  color: #7f9d8b;
  text-align: right;
  user-select: none;
  -webkit-user-select: none;
}

.p2c-code-text {
  white-space: pre;
}

.p2c-code-note {
  position: relative;
  z-index: 1;
  margin: 6px 0 0;
  color: var(--p2c-ink-soft);
  font-size: 10.5px;
  line-height: 1.65;
  overflow-wrap: break-word;
}

/* --------------------------------------------------------- details/notes */

.p2c-rich-details {
  position: relative;
  z-index: 1;
  margin-top: 12px;
  border-top: 1px solid var(--p2c-line);
}

.p2c-rich-details summary {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 9px 2px 6px;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  list-style: none;
}

.p2c-rich-details summary::-webkit-details-marker {
  display: none;
}

.p2c-rich-details summary::before {
  content: "＋";
  flex: none;
  color: var(--p2c-accent);
  font-size: 11px;
  font-weight: 600;
}

.p2c-rich-details[open] summary::before {
  content: "－";
}

@media (hover: hover) {
  .p2c-rich-details summary:hover {
    color: var(--p2c-ink);
  }
}

.p2c-detail-heading {
  margin: 9px 0 3px;
  color: var(--p2c-accent);
  font-size: 9.5px;
  font-weight: 650;
  letter-spacing: 0.08em;
}

.p2c-detail-body {
  margin: 0 0 8px;
  color: var(--p2c-ink-soft);
  font-size: 11.5px;
  line-height: 1.72;
  overflow-wrap: break-word;
}

.p2c-detail-body:last-child {
  margin-bottom: 4px;
}

.p2c-recall-prompt {
  margin: 7px 0 0;
  color: var(--p2c-ink);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.65;
  overflow-wrap: break-word;
}

.p2c-note-label {
  display: block;
  margin-top: 8px;
  color: var(--p2c-ink-faint);
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.08em;
}

.p2c-note-input {
  display: block;
  width: 100%;
  min-height: 66px;
  margin-top: 4px;
  padding: 7px 9px;
  resize: vertical;
  border: 1px solid var(--p2c-line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--p2c-surface) 62%, transparent);
  color: var(--p2c-ink);
  font-family: inherit;
  font-size: 11.5px;
  line-height: 1.65;
}

.p2c-note-input:focus {
  border-color: color-mix(in srgb, var(--p2c-accent) 45%, var(--p2c-line));
  outline: 2px solid var(--p2c-accent-soft);
  outline-offset: 0;
}

.p2c-note-input::placeholder {
  color: var(--p2c-ink-faint);
}

.p2c-understanding-inline {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid var(--p2c-line);
}

.p2c-understanding-title {
  margin: 0 0 3px;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  font-weight: 650;
  line-height: 1.4;
}

.p2c-note-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 10px;
  margin-top: 5px;
  color: var(--p2c-ink-faint);
  font-size: 9px;
  line-height: 1.5;
}

.p2c-note-meta > span:last-child {
  text-align: right;
}

.p2c-note-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 8px;
}

.p2c-note-submit {
  min-height: 30px;
  padding: 0 10px;
  font-size: 11px;
}

.p2c-note-error {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 8px;
  padding: 7px 8px;
  border: 1px solid color-mix(in srgb, var(--p2c-danger) 30%, transparent);
  border-radius: 8px;
  background: var(--p2c-danger-soft);
  color: var(--p2c-danger);
  font-size: 10.5px;
  line-height: 1.55;
}

.p2c-note-error > span {
  flex: 1;
}

.p2c-note-error .p2c-text-btn {
  flex: none;
  margin-top: -2px;
  color: var(--p2c-danger);
}

.p2c-note-empty {
  margin: 9px 0 0;
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  line-height: 1.6;
}

.p2c-note-history {
  display: flex;
  flex-direction: column;
  gap: 9px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.p2c-note-attempt {
  padding: 8px 9px;
  border: 1px solid var(--p2c-line);
  border-radius: 9px;
  background: color-mix(in srgb, var(--p2c-surface) 55%, transparent);
}

.p2c-note-attempt-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.p2c-note-round {
  color: var(--p2c-ink);
  font-size: 10px;
  font-weight: 650;
}

.p2c-verdict {
  padding: 1px 5px;
  border: 1px solid color-mix(in srgb, var(--p2c-line) 80%, transparent);
  border-radius: 999px;
  color: var(--p2c-ink-faint);
  font-size: 9px;
  font-weight: 600;
  line-height: 1.5;
}

.p2c-verdict.is-accurate {
  border-color: color-mix(in srgb, var(--p2c-accent) 35%, transparent);
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-verdict.is-partial {
  border-color: color-mix(in srgb, var(--p2c-warn) 35%, transparent);
  background: var(--p2c-warn-soft);
  color: var(--p2c-warn);
}

.p2c-verdict.is-off {
  border-color: color-mix(in srgb, var(--p2c-danger) 32%, transparent);
  background: var(--p2c-danger-soft);
  color: var(--p2c-danger);
}

.p2c-note-time {
  margin-left: auto;
  color: var(--p2c-ink-faint);
  font-size: 9px;
}

.p2c-note-answer {
  margin: 6px 0 0;
  color: var(--p2c-ink);
  font-size: 11.5px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.p2c-note-pending {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 6px;
  color: var(--p2c-ink-faint);
  font-size: 10px;
}

.p2c-eval {
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px dashed var(--p2c-line);
}

.p2c-eval-summary {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 11px;
  line-height: 1.6;
}

.p2c-eval.is-off .p2c-eval-summary {
  color: color-mix(in srgb, var(--p2c-danger) 80%, var(--p2c-ink));
}

.p2c-eval-section {
  margin-top: 6px;
}

.p2c-eval-heading {
  margin: 0 0 3px;
  color: var(--p2c-accent);
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.06em;
}

.p2c-eval-list {
  margin: 0;
  padding-left: 14px;
  color: var(--p2c-ink-soft);
  font-size: 10.5px;
  line-height: 1.6;
}

.p2c-eval-deviations {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.p2c-eval-deviations > li {
  padding-left: 11px;
  border-left: 2px solid color-mix(in srgb, var(--p2c-warn) 45%, transparent);
}

.p2c-eval-claim {
  margin: 0;
  color: var(--p2c-ink-faint);
  font-size: 10px;
  line-height: 1.5;
  text-decoration: line-through;
  text-decoration-color: color-mix(in srgb, var(--p2c-ink-faint) 55%, transparent);
}

.p2c-eval-correction {
  margin: 1px 0 0;
  color: var(--p2c-ink);
  font-size: 10.5px;
  line-height: 1.55;
}

.p2c-eval-source {
  display: block;
  margin-top: 1px;
  color: var(--p2c-ink-faint);
  font-size: 9px;
  font-style: normal;
}

.p2c-eval-suggestion {
  margin: 7px 0 0;
  padding: 5px 7px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--p2c-accent) 7%, transparent);
  color: var(--p2c-ink);
  font-size: 10.5px;
  line-height: 1.55;
}

.p2c-eval-suggestion > strong {
  color: var(--p2c-accent);
  font-weight: 650;
}

.p2c-eval-meta {
  margin: 5px 0 0;
  color: var(--p2c-ink-faint);
  font-size: 9px;
  line-height: 1.4;
}

/* --------------------------------------------------------------- footer */

.p2c-rich-footer {
  position: relative;
  z-index: 1;
  margin-top: 11px;
  padding-top: 9px;
  border-top: 1px dashed var(--p2c-line);
}

.p2c-backbook {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  color: var(--p2c-ink-soft);
  font-size: 10px;
  line-height: 1.6;
}

.p2c-backbook-label {
  flex: none;
  color: var(--p2c-accent);
  font-weight: 650;
  letter-spacing: 0.04em;
}

.p2c-backbook-text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.p2c-backbook-section {
  display: inline-block;
  margin-right: 4px;
  padding: 0 4px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--p2c-accent) 10%, transparent);
  color: var(--p2c-accent);
  font-family: var(--p2c-mono);
  font-size: 9px;
}

.p2c-rich-footer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 5px;
}

.p2c-rich-footer-row .p2c-page-pills {
  margin-top: 0;
}

.p2c-page-pill-btn {
  min-height: 20px;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease;
}

@media (hover: hover) {
  .p2c-page-pill-btn:hover {
    border-color: color-mix(in srgb, var(--p2c-accent) 45%, var(--p2c-line));
    color: var(--p2c-accent);
  }
}

.p2c-rich-jump {
  margin-left: auto;
  font-size: 10px;
}

/* ----------------------------------------------------------- generation */

.p2c-gen {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--p2c-line);
  border-radius: 10px;
  background: color-mix(in srgb, var(--p2c-surface) 74%, transparent);
}

.p2c-gen-callout,
.p2c-gen-running,
.p2c-gen-success {
  flex-direction: row;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  border-color: color-mix(in srgb, var(--p2c-accent) 22%, var(--p2c-line));
  background: var(--p2c-accent-soft);
}

.p2c-gen-row {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  width: 100%;
}

.p2c-gen-text {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.p2c-gen-title {
  color: var(--p2c-ink);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.4;
}

.p2c-gen-sub {
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.p2c-gen-sub-inline {
  color: var(--p2c-ink-faint);
  font-weight: 450;
}

.p2c-gen-hint {
  margin-left: 5px;
}

.p2c-gen-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--p2c-accent) 14%, transparent);
  color: var(--p2c-accent);
}

.p2c-gen-callout .p2c-gen-text {
  flex: 1 1 7em;
}

.p2c-gen-callout .p2c-btn {
  flex: none;
  min-height: 30px;
  margin-left: auto;
  font-size: 11px;
}

.p2c-gen-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
}

.p2c-gen-copy {
  margin: 0;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  line-height: 1.65;
}

.p2c-gen-privacy {
  margin: 0;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.6;
}

.p2c-gen-track {
  position: relative;
  width: 100%;
  height: 3px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p2c-accent) 16%, transparent);
}

.p2c-gen-track::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 40%;
  border-radius: inherit;
  background: var(--p2c-accent);
  animation: p2c-indeterminate 1.4s ease-in-out infinite;
}

.p2c-gen-success {
  border-color: color-mix(in srgb, var(--p2c-accent) 32%, var(--p2c-line));
}

.p2c-gen-success .p2c-gen-icon {
  background: color-mix(in srgb, var(--p2c-accent) 18%, transparent);
  color: var(--p2c-accent);
}

.p2c-gen-error {
  border-color: color-mix(in srgb, var(--p2c-danger) 38%, transparent);
  background: var(--p2c-danger-soft);
}

.p2c-gen-error .p2c-gen-icon {
  background: color-mix(in srgb, var(--p2c-danger) 12%, transparent);
  color: var(--p2c-danger);
}

.p2c-gen-warnings {
  color: var(--p2c-warn);
}

.p2c-gen-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0 2px;
}

.p2c-chapter-badge {
  height: 20px;
  padding: 0 7px;
  font-size: 9.5px;
}

.p2c-chapter-badge-note {
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
}

.p2c-gen-regenerate {
  margin-left: auto;
  font-size: 10px;
}

.p2c-gen-tasknote {
  color: var(--p2c-ink-faint);
  font-size: 9px;
  line-height: 1.45;
}

.p2c-gen-tasklink {
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: var(--p2c-accent);
  font-size: 9.5px;
  font-weight: 550;
  cursor: pointer;
}

.p2c-gen-cancelled {
  border-color: var(--p2c-line);
  background: var(--p2c-surface-2);
}

.p2c-gen-cancelled .p2c-gen-icon {
  background: var(--p2c-surface-3);
  color: var(--p2c-ink-faint);
}

.p2c-gen-code {
  font-family: var(--p2c-mono);
  font-size: 8.5px;
}

/* ------------------------------------------------------ generation tasks */

.p2c-task-overlay {
  position: absolute;
  inset: 0;
  z-index: 60;
  display: flex;
  justify-content: flex-end;
  background: color-mix(in srgb, #1a1712 22%, transparent);
  animation: p2c-fade-in 140ms ease;
}

.p2c-task-panel {
  display: flex;
  flex-direction: column;
  width: min(338px, 100%);
  height: 100%;
  min-width: 0;
  border-left: 1px solid var(--p2c-line);
  background: var(--p2c-surface);
  box-shadow: -14px 0 36px rgba(25, 22, 17, 0.16);
  animation: p2c-task-in 190ms cubic-bezier(0.22, 0.8, 0.3, 1);
}

body[data-ds-dark-theme] .p2c-task-overlay {
  background: rgba(0, 0, 0, 0.48);
}

.p2c-task-head {
  display: flex;
  flex: none;
  align-items: center;
  gap: 9px;
  padding: 13px 12px 11px;
  border-bottom: 1px solid var(--p2c-line);
}

.p2c-task-mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-task-heading {
  flex: 1 1 auto;
  min-width: 0;
}

.p2c-task-title {
  margin: 0;
  color: var(--p2c-ink);
  font-size: 13.5px;
  font-weight: 650;
  line-height: 1.35;
}

.p2c-task-sub {
  margin: 1px 0 0;
  color: var(--p2c-ink-faint);
  font-size: 9.5px;
  line-height: 1.4;
}

.p2c-task-close {
  width: 30px;
  height: 30px;
}

.p2c-task-sync-error {
  flex: none;
  margin: 8px 12px 0;
  padding: 7px 9px;
  border: 1px solid color-mix(in srgb, var(--p2c-danger) 30%, transparent);
  border-radius: 8px;
  background: var(--p2c-danger-soft);
  color: var(--p2c-ink);
  font-size: 10px;
  line-height: 1.5;
}

.p2c-task-scroll {
  flex: 1 1 auto;
  min-height: 0;
  padding: 10px 12px 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.p2c-task-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.p2c-task-row {
  padding: 10px;
  border: 1px solid var(--p2c-line);
  border-radius: 10px;
  background: var(--p2c-surface-2);
}

.p2c-task-row.is-running {
  border-color: color-mix(in srgb, var(--p2c-accent) 30%, var(--p2c-line));
  background: color-mix(in srgb, var(--p2c-accent) 7%, var(--p2c-surface-2));
}

.p2c-task-row.is-error {
  border-color: color-mix(in srgb, var(--p2c-danger) 24%, var(--p2c-line));
}

.p2c-task-row-head {
  display: flex;
  align-items: flex-start;
  gap: 7px;
}

.p2c-task-dot {
  flex: none;
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-radius: 50%;
  background: var(--p2c-ink-faint);
}

.p2c-task-dot.is-running {
  background: var(--p2c-accent);
  box-shadow: 0 0 0 3px var(--p2c-accent-soft);
  animation: p2c-pulse 1.6s ease-in-out infinite;
}

.p2c-task-dot.is-success {
  background: var(--p2c-accent);
}

.p2c-task-dot.is-error {
  background: var(--p2c-danger);
}

.p2c-task-row-main {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.p2c-task-row-chapter {
  color: var(--p2c-ink);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.p2c-task-row-meta {
  color: var(--p2c-ink-faint);
  font-size: 9px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.p2c-task-status {
  flex: none;
  height: 17px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--p2c-surface-3);
  color: var(--p2c-ink-faint);
  font-size: 8.5px;
  font-weight: 600;
  line-height: 17px;
  white-space: nowrap;
}

.p2c-task-status.is-running {
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-task-status.is-success {
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-task-status.is-error {
  background: var(--p2c-danger-soft);
  color: var(--p2c-danger);
}

.p2c-task-track {
  position: relative;
  height: 2px;
  margin-top: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p2c-accent) 16%, transparent);
}

.p2c-task-track::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 38%;
  border-radius: inherit;
  background: var(--p2c-accent);
  animation: p2c-indeterminate 1.4s ease-in-out infinite;
}

.p2c-task-row-error {
  margin: 6px 0 0;
  color: var(--p2c-danger);
  font-size: 9.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.p2c-task-row-warn {
  margin: 5px 0 0;
  color: var(--p2c-warn);
  font-size: 9px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.p2c-task-row-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 2px;
}

.p2c-task-row-actions .p2c-text-btn {
  min-height: 24px;
  padding: 0 4px;
  font-size: 10px;
}

.p2c-task-empty {
  padding: 42px 14px 20px;
  text-align: center;
}

.p2c-task-empty-icon {
  display: inline-grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-faint);
}

.p2c-task-empty-title {
  margin: 10px 0 4px;
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-weight: 600;
}

.p2c-task-empty-note {
  margin: 0;
  color: var(--p2c-ink-faint);
  font-size: 10px;
  line-height: 1.65;
}

.p2c-task-foot {
  flex: none;
  margin: 0;
  padding: 9px 12px 11px;
  border-top: 1px solid var(--p2c-line);
  color: var(--p2c-ink-faint);
  font-size: 8.5px;
  line-height: 1.5;
}

/* -------------------------------------------------------------- original */

.p2c-original {
  max-width: 33rem;
  margin: 0 auto;
  padding: 21px 20px 24px;
  border: 1px solid var(--p2c-read-edge);
  border-radius: 14px;
  background:
    linear-gradient(180deg, var(--p2c-read-paper-hi) 0, var(--p2c-read-paper) 140px);
  box-shadow: var(--p2c-read-shadow);
  color: var(--p2c-read-ink);
  font-family: var(--p2c-read-serif);
  font-synthesis: none;
}

.p2c-article-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 30px;
}

.p2c-article-eyebrow {
  color: color-mix(in srgb, var(--p2c-accent) 78%, var(--p2c-read-ink));
  font-family: var(--p2c-sans);
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.15em;
  line-height: 1.4;
  text-transform: uppercase;
}

.p2c-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 7px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--p2c-accent);
  font-family: var(--p2c-sans);
  font-size: 10.5px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
}

@media (hover: hover) {
  .p2c-link-btn:hover {
    background: var(--p2c-accent-soft);
  }
}

.p2c-article-head {
  margin-bottom: 4px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--p2c-read-line);
}

.p2c-article-title {
  margin: 5px 0 8px;
  color: var(--p2c-read-ink-strong);
  font-family: var(--p2c-read-serif);
  font-size: 23px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.008em;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.p2c-article-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--p2c-read-faint);
  font-family: var(--p2c-sans);
  font-size: 9.5px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}

.p2c-page-group {
  position: relative;
}

.p2c-page-marker {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 20px 0 11px;
  color: var(--p2c-read-faint);
  font-family: var(--p2c-mono);
  font-size: 8.5px;
  letter-spacing: 0.1em;
  line-height: 1.4;
  scroll-margin-top: 8px;
}

.p2c-page-marker::after {
  content: "";
  flex: 1 1 auto;
  height: 1px;
  background: var(--p2c-read-line);
}

.p2c-original h3,
.p2c-original h4 {
  color: var(--p2c-read-ink-strong);
  font-family: var(--p2c-read-serif);
  font-weight: 600;
  letter-spacing: -0.004em;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.p2c-original h3 {
  margin: 1.75em 0 0.62em;
  font-size: 17.5px;
  line-height: 1.42;
}

.p2c-original h4 {
  margin: 1.55em 0 0.5em;
  font-size: 15px;
  line-height: 1.45;
}

.p2c-original h3:first-child,
.p2c-original h4:first-child {
  margin-top: 0.2em;
}

/*
 * Long-form reading typography: warm paper, ink below maximum contrast, a
 * book serif, and ragged-right English (justified Latin text in a narrow
 * sidebar produces rivers). CJK still justifies by character.
 */
.p2c-original p {
  margin: 0 0 1.12em;
  color: var(--p2c-read-ink);
  font-family: var(--p2c-read-serif);
  font-size: calc(var(--dsh-content-font-size, 14px) + 1.5px);
  font-weight: 400;
  line-height: 1.9;
  letter-spacing: 0.002em;
  overflow-wrap: break-word;
  text-align: start;
  text-wrap: pretty;
  hyphens: manual;
  -webkit-hyphens: manual;
  font-kerning: normal;
  font-variant-ligatures: common-ligatures;
  font-variant-numeric: oldstyle-nums proportional-nums;
  orphans: 2;
  widows: 2;
}

.p2c-original[lang="zh"] p,
.p2c-original[lang="zh-Hans"] p {
  line-height: 1.98;
  letter-spacing: 0.015em;
  text-align: justify;
  text-justify: inter-character;
  hyphens: manual;
  font-variant-numeric: normal;
}

.p2c-original[lang="en"] p {
  text-align: start;
  hyphens: auto;
  -webkit-hyphens: auto;
}

.p2c-original ::selection {
  background: color-mix(in srgb, var(--p2c-accent) 22%, transparent);
}

.p2c-original-end {
  display: flex;
  justify-content: center;
  margin-top: 22px;
  padding-top: 15px;
  border-top: 1px solid var(--p2c-read-line);
}

.p2c-original-end .p2c-link-btn {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--p2c-read-line);
  border-radius: 8px;
  background: var(--p2c-read-paper-hi);
  color: var(--p2c-read-ink-soft);
  font-size: 11px;
}

/* ----------------------------------------------------------- study stats */

/*
 * The stats board sits between the shelf notice and the scrolling book list,
 * so it shares the shelf's paper surface. Level 0 is a token surface and the
 * four heat levels escalate by mixing the accent into that surface; the dark
 * theme follows automatically because every value derives from a token.
 */

.p2c-shelf-stats {
  /* Never shrink the board away from the reader: the book list below has its
     own scroll area. A short pane caps the slot instead, and it then scrolls
     internally so the totals row is still reachable. */
  flex: 0 0 auto;
  max-height: 60vh;
  min-height: 0;
  padding: 9px 12px 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.p2c-stats {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 11px 10px;
  border: 1px solid var(--p2c-line);
  border-radius: var(--p2c-radius-lg);
  background: var(--p2c-paper-hi);
}

.p2c-stats-head {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.p2c-stats-title {
  flex: none;
  margin: 0;
  color: var(--p2c-ink);
  font-size: 12.5px;
  font-weight: 650;
  letter-spacing: 0.01em;
  white-space: nowrap;
}

/* Title + chevron form the collapse control; the heading keeps its semantics. */
.p2c-stats-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  min-height: 20px;
  margin: 0 -3px;
  padding: 0 3px;
  border: 0;
  border-radius: 5px;
  background: none;
  font: inherit;
  color: inherit;
  letter-spacing: inherit;
  cursor: pointer;
}

.p2c-stats-toggle:hover {
  background: var(--p2c-hover);
}

.p2c-stats-chevron {
  flex: none;
  color: var(--p2c-ink-faint);
  transition: transform 140ms ease;
}

.p2c-stats.is-collapsed .p2c-stats-chevron {
  transform: rotate(-90deg);
}

.p2c-stats-window {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--p2c-ink-faint);
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Collapsed: the window chip makes room for the one-line abbreviated figures. */
.p2c-stats.is-collapsed .p2c-stats-window {
  display: none;
}

.p2c-stats-summary {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--p2c-ink-soft);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.p2c-stats-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.p2c-stats-body[hidden] {
  display: none;
}

.p2c-stats-refresh {
  width: 26px;
  height: 26px;
  margin: -4px -4px -4px 0;
}

/* The one animation on this board: the refresh glyph reuses the existing spin. */
.p2c-stats-refresh.is-spinning svg {
  animation: p2c-spin 720ms linear infinite;
}

.p2c-stats-error {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px 7px 9px;
  border: 1px solid color-mix(in srgb, var(--p2c-danger) 28%, transparent);
  border-radius: 8px;
  background: var(--p2c-danger-soft);
  color: var(--p2c-ink);
  font-size: 10.5px;
  line-height: 1.45;
}

.p2c-stats-error-text {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.p2c-stats-error-actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.p2c-stats-error .p2c-text-btn {
  min-height: 24px;
  padding: 0 5px;
  font-size: 10.5px;
}

.p2c-stats-loading {
  margin: 0;
  color: var(--p2c-ink-faint);
  font-size: 10.5px;
  line-height: 1.5;
}

.p2c-stats-empty {
  margin: 0;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  line-height: 1.55;
}

/*
 * Three figures stay on one row at every sidebar width, but they are a compact
 * stat strip rather than three boxed tiles: no border/background, label above
 * value, so the whole row costs well under half the old tile height.
 */
.p2c-stats-tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.p2c-stats-tile {
  display: flex;
  flex-direction: column;
  gap: 0;
  min-width: 0;
  padding: 0;
}

.p2c-stats-tile + .p2c-stats-tile {
  padding-left: 7px;
  border-left: 1px solid var(--p2c-line);
}

.p2c-stats-tile-label {
  color: var(--p2c-ink-faint);
  font-size: 9px;
  letter-spacing: 0.01em;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.p2c-stats-tile-value {
  color: var(--p2c-ink);
  font-size: 13.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Month row + weekday column share the grid's cell width, so labels never drift. */
.p2c-heat {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  /*
   * A 7-row grid of square cells grows very tall in a wide pane, so the heatmap
   * is capped and centred instead of filling the card's width. The compact cap
   * (~14px cells) roughly halves the board height while keeping the weekday
   * rows readable; it is a max-width, never a fixed cell size.
   */
  width: 100%;
  max-width: 100px;
  margin-inline: auto;
}

.p2c-heat-body {
  display: flex;
  gap: 3px;
  min-width: 0;
}

.p2c-heat-weekdays {
  display: grid;
  flex: none;
  grid-template-rows: repeat(7, minmax(0, 1fr));
  gap: 3px;
  width: 16px;
  color: var(--p2c-ink-faint);
  font-size: 8px;
  line-height: 1;
}

.p2c-heat-weekdays > span {
  display: flex;
  align-items: center;
  justify-content: center;
}

.p2c-heat-grid {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: repeat(var(--p2c-heat-cols, 5), minmax(0, 1fr));
  gap: 3px;
  min-width: 0;
}

/*
 * One grid row per weekday (Monday→Sunday) and one column per week: the JSX
 * emits row-major, so auto-placement lays each weekday's cells across the
 * weeks exactly as the contribution graph reads.
 */
.p2c-heat-cell {
  display: block;
  aspect-ratio: 1;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 2.5px;
  background: var(--p2c-surface-3);
}

.p2c-heat-cell.is-1 {
  background: color-mix(in srgb, var(--p2c-accent) 26%, var(--p2c-surface-3));
}

.p2c-heat-cell.is-2 {
  background: color-mix(in srgb, var(--p2c-accent) 46%, var(--p2c-surface-3));
}

.p2c-heat-cell.is-3 {
  background: color-mix(in srgb, var(--p2c-accent) 68%, var(--p2c-surface-3));
}

.p2c-heat-cell.is-4 {
  background: color-mix(in srgb, var(--p2c-accent) 92%, var(--p2c-surface-3));
}

.p2c-heat-cell.is-today {
  border-color: var(--p2c-accent);
  box-shadow: 0 0 0 1px var(--p2c-accent) inset;
}

.p2c-heat-cell.is-out {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--p2c-line) 70%, transparent);
  background: transparent;
}

.p2c-heat-legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  color: var(--p2c-ink-faint);
  font-size: 8px;
  line-height: 1;
}

.p2c-heat-swatch {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  background: var(--p2c-surface-3);
}

.p2c-heat-swatch.is-1 {
  background: color-mix(in srgb, var(--p2c-accent) 26%, var(--p2c-surface-3));
}

.p2c-heat-swatch.is-2 {
  background: color-mix(in srgb, var(--p2c-accent) 46%, var(--p2c-surface-3));
}

.p2c-heat-swatch.is-3 {
  background: color-mix(in srgb, var(--p2c-accent) 68%, var(--p2c-surface-3));
}

.p2c-heat-swatch.is-4 {
  background: color-mix(in srgb, var(--p2c-accent) 92%, var(--p2c-surface-3));
}

.p2c-stats-totals {
  margin: 0;
  padding-top: 5px;
  border-top: 1px solid var(--p2c-line);
  color: var(--p2c-ink-soft);
  font-size: 9.5px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.p2c-stats-totals strong {
  color: var(--p2c-ink);
  font-weight: 650;
}

/* ---------------------------------------------------------- compact pane */

@container pdf2card (max-width: 379px) {
  .p2c-shelf-head {
    padding: 11px 11px 9px;
  }

  .p2c-shelf-scroll {
    padding: 9px 10px 18px;
  }

  .p2c-reader-scroll {
    padding: 10px 10px 26px;
  }

  .p2c-book {
    padding: 9px;
  }

  .p2c-book-open {
    gap: 8px;
  }

  .p2c-cover {
    width: 40px;
    height: 56px;
    font-size: 18px;
  }

  .p2c-paper-card {
    padding: 16px 14px 13px;
  }

  .p2c-card-front {
    font-size: 17.5px;
  }

  .p2c-card-back p {
    font-size: 13px;
  }

  .p2c-rich-card {
    padding: 15px 13px 12px;
  }

  .p2c-rich-question {
    font-size: 18.5px;
  }

  .p2c-code-head {
    padding: 7px 9px 5px;
  }

  .p2c-code-badges {
    padding: 5px 9px 0;
  }

  .p2c-code-line {
    padding: 0 9px;
  }

  .p2c-code-pre {
    font-size: 11px;
  }

  .p2c-code-source {
    font-size: 8px;
  }

  .p2c-gen {
    padding: 8px 9px;
  }

  .p2c-gen-callout .p2c-btn {
    margin-left: 0;
  }

  .p2c-article-title {
    font-size: 21px;
  }

  .p2c-original {
    padding: 17px 14px 20px;
    border-radius: 12px;
  }

  .p2c-reader-scroll.is-original {
    padding: 10px 10px 26px;
  }

  .p2c-task-panel {
    width: 100%;
  }

  .p2c-reader-note {
    margin: 7px 8px 0;
  }

  .p2c-shelf-notice {
    margin: 8px 10px 0;
  }

  .p2c-segment button {
    min-width: 42px;
    padding: 0 6px;
  }

  .p2c-book-date {
    display: none;
  }

  .p2c-shelf-stats {
    padding: 8px 10px 0;
  }

  .p2c-stats {
    gap: 5px;
    padding: 8px 10px 9px;
  }

  .p2c-stats-tiles {
    gap: 4px;
  }

  .p2c-stats-tile {
    padding: 0;
  }

  .p2c-stats-tile + .p2c-stats-tile {
    padding-left: 6px;
  }

  .p2c-stats-tile-label {
    font-size: 8.5px;
  }

  .p2c-stats-tile-value {
    font-size: 12.5px;
  }

  .p2c-heat,
  .p2c-heat-body,
  .p2c-heat-grid {
    gap: 3px;
  }

  .p2c-heat-weekdays {
    gap: 3px;
  }

  .p2c-stats-totals {
    font-size: 9px;
  }
}

@container pdf2card (max-width: 339px) {
  .p2c-count {
    display: none;
  }

  .p2c-segment button span {
    display: none;
  }

  .p2c-segment button {
    min-width: 34px;
  }

  .p2c-reader-title {
    font-size: 12px;
  }

  .p2c-book-meta {
    font-size: 10px;
  }

  /* The weekday abbreviations cost a whole lane; below 340px the grid keeps
     only its cells and every cell gains width. */
  .p2c-heat-weekdays {
    display: none;
  }

  .p2c-stats-tile-label {
    font-size: 8px;
  }

  .p2c-stats-tile-value {
    font-size: 12.5px;
  }
}

/* ------------------------------------------------------------- animation */

@keyframes p2c-spin {
  to { transform: rotate(360deg); }
}

@keyframes p2c-indeterminate {
  0% { transform: translateX(-110%); }
  60% { transform: translateX(160%); }
  100% { transform: translateX(260%); }
}

@keyframes p2c-shimmer {
  0% { background-position: 130% 0; }
  100% { background-position: -80% 0; }
}

@keyframes p2c-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes p2c-task-in {
  from { opacity: 0; transform: translateX(18px); }
  to { opacity: 1; transform: translateX(0); }
}

@keyframes p2c-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

@media (prefers-reduced-motion: reduce) {
  .p2c-root *,
  .p2c-root *::before,
  .p2c-root *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
`

let styleUsers = 0
let styleElement: HTMLStyleElement | null = null

/**
 * Inject the plugin stylesheet once and return a release callback.
 *
 * The refcount lets the header entry and the tab body both mount without
 * fighting over the tag; it is removed when the last one unmounts.
 */
export function installPdf2cardStyles(): () => void {
  if (typeof document === 'undefined') return () => {}
  styleUsers += 1
  if (styleElement === null || !styleElement.isConnected) {
    const existing = document.querySelector<HTMLStyleElement>('style[data-plugin="dsh-pdf2card"]')
    if (existing !== null) {
      styleElement = existing
    } else {
      const element = document.createElement('style')
      element.dataset.plugin = 'dsh-pdf2card'
      element.textContent = pdf2cardCss
      document.head.appendChild(element)
      styleElement = element
    }
  }
  let released = false
  return () => {
    if (released) return
    released = true
    styleUsers = Math.max(0, styleUsers - 1)
    if (styleUsers === 0 && styleElement !== null) {
      styleElement.remove()
      styleElement = null
    }
  }
}

/** Component-level installer for the body and the header entry. */
export function usePluginStyles(): void {
  useEffect(() => installPdf2cardStyles(), [])
}
