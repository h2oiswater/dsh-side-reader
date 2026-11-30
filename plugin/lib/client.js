window.__ModuleLoader__.load({ id: "@apenga/dsh-side-reader", factory: (require) => {var module = { exports: {} }; var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.tsx
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// locale/zh.json
var meta = {
  title: "dsh side reader",
  description: "\u5728 DeepSeek Harness \u4F1A\u8BDD\u65C1\u9605\u8BFB PDF\u3002\u5BFC\u5165\u4E66\u67B6\u540E\u53EF\u81EA\u52A8\u62C6\u7AE0\uFF0C\u5728\u539F\u6587\u4E0E\u5B66\u4E60\u5361\u7247\u4E4B\u95F4\u5207\u6362\uFF0C\u5E76\u67E5\u770B\u9605\u8BFB\u7EDF\u8BA1\u3002\u652F\u6301\u7528 AI \u751F\u6210\u7CBE\u8BFB\u5361\u548C\u8BC4\u4F30\u590D\u8FF0\u3002PDF \u9700\u8981\u6709\u6587\u672C\u5C42\u3002"
};
var selection = {
  actions: "\u9009\u4E2D\u6587\u5B57",
  translate: "\u7FFB\u8BD1",
  translating: "\u6B63\u5728\u7FFB\u8BD1\u2026",
  translationFailed: "\u7FFB\u8BD1\u5931\u8D25",
  ask: "\u63D0\u95EE",
  askHint: "\u5728 dsh-side-reader \u5DE5\u4F5C\u533A\u7684\u65B0\u4F1A\u8BDD\u4E2D\u5F15\u7528\u9009\u4E2D\u7684\u6587\u5B57",
  opening: "\u6B63\u5728\u6253\u5F00\u4F1A\u8BDD\u2026",
  openFailed: "\u6253\u5F00\u4F1A\u8BDD\u5931\u8D25",
  quoteLabel: "\u9605\u8BFB\u6458\u5F55",
  card: "\u5361\u7247",
  original: "\u539F\u6587"
};

// src/client/api.ts
var API_ROOT = "api/pdf2card/";
var Pdf2cardApiError = class extends Error {
  code;
  status;
  constructor(message, code, status) {
    super(message);
    this.name = "Pdf2cardApiError";
    this.code = code;
    this.status = status;
  }
};
function endpoint(path) {
  return new URL(`${API_ROOT}${path}`, document.baseURI);
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
async function responseError(response) {
  const fallback = `\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${response.status}\uFF09`;
  let payload;
  try {
    payload = await response.json();
  } catch {
    return new Pdf2cardApiError(fallback, "http-error", response.status);
  }
  const body = isRecord(payload) && isRecord(payload.error) ? {
    code: typeof payload.error.code === "string" ? payload.error.code : "http-error",
    message: typeof payload.error.message === "string" ? payload.error.message : fallback
  } : void 0;
  const message = body?.message.trim() ? body.message : fallback;
  return new Pdf2cardApiError(message, body?.code ?? "http-error", response.status);
}
async function readJson(response) {
  if (!response.ok) throw await responseError(response);
  try {
    return await response.json();
  } catch {
    throw new Pdf2cardApiError("\u54CD\u5E94\u4E0D\u662F\u6709\u6548\u7684 JSON", "invalid-json", response.status);
  }
}
async function listBooks(signal) {
  const response = await fetch(endpoint("books"), { signal });
  const payload = await readJson(response);
  return payload.books;
}
async function importPdf(file, signal) {
  const response = await fetch(endpoint("import"), {
    method: "POST",
    headers: {
      "content-type": "application/pdf",
      "x-pdf2card-filename": encodeURIComponent(file.name)
    },
    body: file,
    signal
  });
  const payload = await readJson(response);
  return payload.book;
}
async function getBook(id, signal) {
  const url = endpoint("book");
  url.searchParams.set("id", id);
  const response = await fetch(url, { signal });
  const payload = await readJson(response);
  return payload.book;
}
async function deleteBook(id, signal) {
  const response = await fetch(endpoint("delete"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id }),
    signal
  });
  if (!response.ok) throw await responseError(response);
}
async function startGeneration(request, signal) {
  const response = await fetch(endpoint("generate"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal
  });
  const payload = await readJson(response);
  if (!isRecord(payload) || !isRecord(payload.job)) {
    throw new Pdf2cardApiError(
      "\u5BBF\u4E3B\u4ECD\u5728\u8FD0\u884C\u65E7\u7248 dsh side reader\uFF0C\u8BF7\u91CD\u542F DeepSeek Harness \u540E\u518D\u751F\u6210\u3002",
      "host-outdated",
      response.status
    );
  }
  return payload.job;
}
async function listGenerationJobs(signal) {
  const response = await fetch(endpoint("generate/jobs"), { signal });
  const payload = await readJson(response);
  return payload.jobs;
}
async function cancelGeneration(jobId, signal) {
  const response = await fetch(endpoint("generate/cancel"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId }),
    signal
  });
  const payload = await readJson(response);
  return payload.job;
}
async function getNotes(bookId, signal) {
  const url = endpoint("notes");
  url.searchParams.set("bookId", bookId);
  const response = await fetch(url, { signal });
  const payload = await readJson(response);
  return payload.notes;
}
async function appendNote(request, signal) {
  const response = await fetch(endpoint("notes"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal
  });
  return readJson(response);
}
async function evaluateNote(request, signal) {
  const response = await fetch(endpoint("evaluate"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal
  });
  return readJson(response);
}
async function prepareReaderWorkspace() {
  const response = await fetch(endpoint("reader-workspace"), { method: "POST" });
  const { path } = await readJson(response);
  return path;
}
async function translateSelection(text, sessionId, signal) {
  const response = await fetch(endpoint("translate"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, sessionId }),
    signal
  });
  const payload = await readJson(response);
  return payload.translation;
}
var STATS_OUTDATED_MESSAGE = "\u5BBF\u4E3B\u8FD8\u6CA1\u52A0\u8F7D\u5B66\u4E60\u7EDF\u8BA1\uFF0C\u8BF7\u91CD\u542F DeepSeek Harness \u540E\u518D\u8BD5\u3002";
function statsOutdatedHost() {
  return new Pdf2cardApiError(STATS_OUTDATED_MESSAGE, "host-outdated", 404);
}
async function getStats(windowDays = 30, signal) {
  const url = endpoint("stats");
  url.searchParams.set("days", String(windowDays));
  const response = await fetch(url, { signal });
  if (response.status === 404) throw statsOutdatedHost();
  const payload = await readJson(response);
  return payload.stats;
}
async function addStats(delta, signal) {
  const response = await fetch(endpoint("stats"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(delta),
    keepalive: true,
    signal
  });
  if (response.status === 404) throw statsOutdatedHost();
  const payload = await readJson(response);
  return payload.stats;
}
var httpApi = {
  listBooks,
  importPdf,
  getBook,
  deleteBook,
  startGeneration,
  listGenerationJobs,
  cancelGeneration,
  getNotes,
  appendNote,
  evaluateNote,
  translateSelection,
  getStats,
  addStats
};
function isAbortError(error) {
  return error instanceof DOMException ? error.name === "AbortError" : error instanceof Error && error.name === "AbortError";
}
function errorMessage(error) {
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  return "\u53D1\u751F\u672A\u77E5\u9519\u8BEF";
}

// src/shared/reader-workspace.ts
var READER_WORKSPACE_NAME = "dsh-side-reader";

// src/client/components/BookshelfBody.tsx
var import_react12 = require("react");

// src/client/progress.ts
var PROGRESS_STORAGE_KEY = "pdf2card.progress.v1";
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function nonNegativeInteger(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  const integer = Math.floor(value);
  return integer >= 0 ? integer : void 0;
}
function parseState(raw) {
  if (raw === null || raw.trim() === "") return { books: {} };
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { books: {} };
  }
  if (!isRecord2(value) || !isRecord2(value.books)) return { books: {} };
  const books = {};
  for (const [bookId, entry] of Object.entries(value.books)) {
    if (!isRecord2(entry)) continue;
    const chapterIndex = nonNegativeInteger(entry.chapterIndex);
    const cardIndex = nonNegativeInteger(entry.cardIndex);
    const mode = entry.mode === "cards" ? "cards" : entry.mode === "original" ? "original" : void 0;
    const updatedAt = typeof entry.updatedAt === "string" ? entry.updatedAt : void 0;
    if (chapterIndex === void 0 || cardIndex === void 0 || mode === void 0 || updatedAt === void 0) {
      continue;
    }
    books[bookId] = { bookId, chapterIndex, cardIndex, mode, updatedAt };
  }
  const lastBookId = typeof value.lastBookId === "string" ? value.lastBookId : void 0;
  return lastBookId === void 0 ? { books } : { lastBookId, books };
}
function readProgressState() {
  try {
    if (typeof localStorage === "undefined") return { books: {} };
    return parseState(localStorage.getItem(PROGRESS_STORAGE_KEY));
  } catch {
    return { books: {} };
  }
}
function readBookProgress(bookId) {
  return readProgressState().books[bookId];
}
function saveReadingProgress(bookId, position) {
  if (typeof localStorage === "undefined") return;
  const state = readProgressState();
  state.books[bookId] = {
    bookId,
    chapterIndex: position.chapterIndex,
    cardIndex: position.cardIndex,
    mode: position.mode,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  state.lastBookId = bookId;
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
  }
}
function forgetReadingProgress(bookId) {
  if (typeof localStorage === "undefined") return;
  const state = readProgressState();
  delete state.books[bookId];
  if (state.lastBookId === bookId) delete state.lastBookId;
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
  }
}

// src/client/styles.ts
var import_react = require("react");
var pdf2cardCss = `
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
  --p2c-paper-hi: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #ffffff) 96%, #fffdf4);
  --p2c-sans: var(--dsh-font-family-text, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif);
  --p2c-serif: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", serif;
  --p2c-reading: Georgia, "Times New Roman", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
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
  --p2c-paper-hi: color-mix(in srgb, var(--dsw-alias-bg-layer-1, #1b1f24) 95%, #f0e2c6);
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
  --p2c-reader-gutter: clamp(16px, 4.5cqi, 26px);
  --p2c-chapterbar-height: 46px;
  --p2c-chapterbar-inset: 14px;
  --p2c-chapterbar-gutter: clamp(14px, 7cqi, 34px);
  --p2c-reader-bottom-space: calc(var(--p2c-chapterbar-height) + var(--p2c-chapterbar-inset) + 12px);
  position: relative;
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
  position: sticky;
  z-index: 2;
  inset-block-end: var(--p2c-chapterbar-inset);
  inline-size: min(23rem, calc(100% - 2 * var(--p2c-chapterbar-gutter)));
  block-size: var(--p2c-chapterbar-height);
  margin-inline: auto;
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
  padding-inline: 6px;
  border: 0;
  border-radius: 999px;
  background: var(--p2c-surface-2);
  --dsw-elevation-stroke-color: var(--p2c-line-strong);
  box-shadow: var(--dsw-elevation-prominent, 0 0 0 1px var(--p2c-line-strong));
}

@supports (background: color-mix(in srgb, white 48%, transparent)) and
  ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .p2c-chapterbar {
    background: color-mix(in srgb, var(--p2c-surface-2) 48%, transparent);
    -webkit-backdrop-filter: blur(16px) saturate(125%);
    backdrop-filter: blur(16px) saturate(125%);
  }
}

@media (prefers-reduced-transparency: reduce) {
  .p2c-chapterbar {
    background: var(--p2c-surface-2);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}

.p2c-chapterbar .p2c-icon-btn {
  border-radius: 50%;
  color: var(--p2c-ink);
}

.p2c-chapterbar .p2c-card-step {
  width: auto;
  min-width: 32px;
  gap: 2px;
  padding-inline: 6px;
  border-radius: 999px;
  font-size: 11px;
  white-space: nowrap;
}

.p2c-select-wrap {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  gap: 5px;
  min-width: 0;
  min-height: 34px;
  padding-inline: 8px;
  border-radius: 999px;
}

.p2c-select-wrap:has(> select:focus-visible) {
  outline: 2px solid var(--dsw-focus-ring-color, #2f6b4f);
  outline-offset: 1px;
}

@media (hover: hover) {
  .p2c-select-wrap:hover {
    background: var(--p2c-hover);
  }
}

.p2c-select-wrap > svg {
  flex: none;
  color: var(--p2c-ink-soft);
  pointer-events: none;
}

.p2c-chapter-caption {
  display: grid;
  flex: 1 1 auto;
  gap: 1px;
  min-width: 0;
  line-height: 1.25;
  text-align: center;
}

.p2c-chapter-name {
  overflow: hidden;
  color: var(--p2c-ink);
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.p2c-chapter-position {
  color: var(--p2c-ink-soft);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.p2c-chapter-select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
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

.p2c-reader-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.p2c-reader-scroll {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding-block: 12px var(--p2c-chapterbar-inset);
  overflow-y: auto;
  overscroll-behavior: contain;
  scroll-padding-block-end: var(--p2c-reader-bottom-space);
}

/* The sticky bar stays inside the scroll area so gestures on it can scroll the reader. */
.p2c-reader-flow {
  display: flex;
  flex-direction: column;
  min-block-size: 100%;
}

.p2c-reader-content {
  flex: 1 0 auto;
  min-width: 0;
  padding-block-end: 12px;
}

.p2c-reader-scroll.is-original {
  padding-top: 14px;
}

.p2c-selection-popup {
  position: absolute;
  z-index: 4;
  display: flex;
  flex-direction: column;
  width: max-content;
  max-width: min(340px, calc(100% - 16px));
  padding: 4px;
  border: 1px solid var(--p2c-line-strong);
  border-radius: var(--p2c-radius);
  background: var(--p2c-surface);
  box-shadow: var(--dsw-alias-shadow-medium, 0 4px 16px var(--p2c-line-strong));
}

.p2c-selection-actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 4px;
}

.p2c-selection-actions [aria-disabled="true"] {
  opacity: 0.6;
  cursor: default;
}

.p2c-selection-result {
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  margin-top: 4px;
  padding: 7px 8px;
  border-top: 1px solid var(--p2c-line);
  color: var(--p2c-ink);
  font-size: 13px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}

.p2c-selection-result:empty {
  margin: 0;
  padding: 0;
  border: 0;
}

.p2c-selection-result[role="alert"] {
  color: var(--p2c-danger);
}

/* ----------------------------------------------------------------- cards */

.p2c-cards {
  display: flex;
  flex-direction: column;
  gap: 11px;
  width: min(35rem, 100%);
  min-width: 0;
  margin: 0 auto;
}

.p2c-paper-card {
  padding: 18px 17px 14px;
  font-family: var(--dsw-font-family, var(--p2c-sans));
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
  color: var(--p2c-ink-soft);
  font-size: 9.5px;
  font-weight: 650;
  letter-spacing: 0.09em;
  line-height: 1.4;
  text-overflow: ellipsis;
  text-transform: uppercase;
  white-space: nowrap;
}

.p2c-card-front {
  position: relative;
  z-index: 1;
  margin: 9px 0 13px;
  color: var(--p2c-ink);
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
  border-inline-start: 2px solid var(--p2c-line-strong);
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
  border: 1px solid var(--p2c-line);
  border-radius: var(--p2c-radius);
  background: var(--p2c-surface-2);
  color: var(--p2c-ink-soft);
  font-size: 11.5px;
  line-height: 1.68;
}

.p2c-excerpt::before {
  content: "\u201C";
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
  border: 1px solid var(--p2c-line-strong);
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
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--p2c-line);
}

.p2c-card-actions .p2c-text-btn {
  color: var(--p2c-accent);
  font-size: 10.5px;
}

.p2c-card-counter {
  flex: none;
  color: var(--p2c-ink-soft);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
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
  color: var(--p2c-ink-soft);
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

.p2c-rich-question {
  position: relative;
  z-index: 1;
  margin: 9px 0 7px;
  color: var(--p2c-ink);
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
  border: 1px solid var(--p2c-line-strong);
  border-radius: 11px;
  background: var(--p2c-surface);
}

.p2c-code-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
  margin: 0;
  padding: 8px 11px 6px;
  background: var(--p2c-surface-2);
}

.p2c-code-caption {
  color: var(--p2c-ink);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.p2c-code-source {
  color: var(--p2c-ink-soft);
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
  background: var(--p2c-surface);
}

.p2c-code-badge,
.p2c-prov-badge {
  display: inline-flex;
  align-items: center;
  height: 15px;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--p2c-hover);
  color: var(--p2c-ink-soft);
  font-family: var(--p2c-mono);
  font-size: 8px;
  letter-spacing: 0.02em;
  line-height: 1;
  white-space: nowrap;
}

.p2c-prov-badge.is-verbatim {
  color: var(--p2c-accent);
}

.p2c-prov-badge.is-paraphrased {
  color: var(--p2c-warn);
}

.p2c-code-focus {
  background: var(--p2c-accent-soft);
  color: var(--p2c-accent);
}

.p2c-code-pre {
  max-width: 100%;
  margin: 0;
  padding: 7px 0 9px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, var(--p2c-ink-faint)) transparent;
  background: var(--p2c-surface);
  color: var(--p2c-ink);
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
  color: var(--p2c-ink-soft);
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
  content: "\uFF0B";
  flex: none;
  color: var(--p2c-accent);
  font-size: 11px;
  font-weight: 600;
}

.p2c-rich-details[open] summary::before {
  content: "\uFF0D";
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
  border-top: 1px solid var(--p2c-line);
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
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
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
  padding: 21px var(--p2c-reader-gutter) 24px;
  font-family: var(--dsw-font-family, var(--p2c-sans));
  font-size: var(--dsh-content-font-size, 14px);
}

.p2c-article-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 30px;
}

.p2c-article-eyebrow {
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}

.p2c-original .p2c-link-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 32px;
  padding: 0 7px;
  border: 0;
  border-radius: var(--p2c-radius);
  background: transparent;
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-weight: 550;
  white-space: nowrap;
  cursor: pointer;
}

@media (hover: hover) {
  .p2c-original .p2c-link-btn:hover {
    background: var(--p2c-hover);
    color: var(--p2c-ink);
  }
}

.p2c-article-head {
  margin-bottom: 4px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--p2c-line);
}

.p2c-article-title {
  margin: 5px 0 8px;
  font-size: 1.6em;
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
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.p2c-page-group {
  position: relative;
}

.p2c-page-marker {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 20px 0 11px;
  color: var(--p2c-ink-soft);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.4;
  scroll-margin-top: 8px;
}

.p2c-page-marker::after {
  content: "";
  flex: 1 1 auto;
  height: 1px;
  background: var(--p2c-line);
}

.p2c-page-group > h3,
.p2c-page-group > h4 {
  font-weight: 600;
  letter-spacing: -0.004em;
  overflow-wrap: break-word;
  text-wrap: balance;
}

.p2c-page-group > h3 {
  margin: 1.75em 0 0.62em;
  font-size: 1.25em;
  line-height: 1.42;
}

.p2c-page-group > h4 {
  margin: 1.55em 0 0.5em;
  font-size: 1.1em;
  line-height: 1.45;
}

.p2c-page-marker + h3,
.p2c-page-marker + h4 {
  margin-top: 0.2em;
}

.p2c-page-group > p {
  margin: 0 0 1.12em;
  line-height: 1.75;
  overflow-wrap: break-word;
  text-align: start;
  text-wrap: pretty;
}

.p2c-original[lang="zh"] .p2c-page-group > p,
.p2c-original[lang="zh-Hans"] .p2c-page-group > p {
  line-height: 1.85;
  text-align: justify;
  text-justify: inter-character;
}

.p2c-original[lang="en"] .p2c-page-group > p {
  hyphens: auto;
  -webkit-hyphens: auto;
}

.p2c-original-end {
  display: flex;
  justify-content: center;
  margin-top: 22px;
  padding-top: 15px;
  border-top: 1px solid var(--p2c-line);
}

.p2c-original .p2c-blank-note {
  color: var(--p2c-ink-soft);
  font-size: 12px;
}

.p2c-original-end .p2c-link-btn,
.p2c-original .p2c-blank .p2c-link-btn {
  min-height: 34px;
  padding: 0 12px;
  border: 1px solid var(--p2c-line);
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
 * One grid row per weekday (Monday\u2192Sunday) and one column per week: the JSX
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

/* --------------------------------------------------------- reader width */

@container pdf2card (max-width: 36rem) {
  .p2c-cards > .p2c-gen,
  .p2c-cards > .p2c-gen-badges,
  .p2c-cards > .p2c-blank {
    margin-inline: var(--p2c-reader-gutter);
  }

  .p2c-cards > .p2c-paper-card {
    padding-inline: var(--p2c-reader-gutter);
  }

  .p2c-cards > .p2c-paper-card:focus-visible {
    outline-offset: -2px;
  }
}

/* ---------------------------------------------------------- compact pane */

@container pdf2card (max-width: 280px) {
  .p2c-card-step > span {
    display: none;
  }
}

@container pdf2card (max-width: 379px) {
  .p2c-shelf-head {
    padding: 11px 11px 9px;
  }

  .p2c-shelf-scroll {
    padding: 9px 10px 18px;
  }

  .p2c-reader-scroll {
    padding-block-start: 10px;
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

  .p2c-original {
    padding-block: 17px 20px;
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
`;
var styleUsers = 0;
var styleElement = null;
function installPdf2cardStyles() {
  if (typeof document === "undefined") return () => {
  };
  styleUsers += 1;
  if (styleElement === null || !styleElement.isConnected) {
    const existing = document.querySelector('style[data-plugin="dsh-pdf2card"]');
    if (existing !== null) {
      styleElement = existing;
    } else {
      const element = document.createElement("style");
      element.dataset.plugin = "dsh-pdf2card";
      element.textContent = pdf2cardCss;
      document.head.appendChild(element);
      styleElement = element;
    }
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    styleUsers = Math.max(0, styleUsers - 1);
    if (styleUsers === 0 && styleElement !== null) {
      styleElement.remove();
      styleElement = null;
    }
  };
}
function usePluginStyles() {
  (0, import_react.useEffect)(() => installPdf2cardStyles(), []);
}

// src/client/useGenerationJobs.ts
var import_react2 = require("react");
function byStartedAtDesc(left, right) {
  return Date.parse(right.startedAt) - Date.parse(left.startedAt);
}
function upsertJob(jobs, job) {
  const index = jobs.findIndex((candidate) => candidate.id === job.id);
  const next = index === -1 ? [job, ...jobs] : jobs.map((candidate) => candidate.id === job.id ? job : candidate);
  return next.sort(byStartedAtDesc);
}
function jobForChapter(jobs, bookId, chapterIndex) {
  return jobs.find((job) => job.bookId === bookId && job.chapterIndex === chapterIndex);
}
function useGenerationJobs({
  client,
  sessionId,
  bookId,
  onBookUpdated,
  onBookCount
}) {
  const [jobs, setJobs] = (0, import_react2.useState)([]);
  const [dismissed, setDismissed] = (0, import_react2.useState)(() => /* @__PURE__ */ new Set());
  const [error, setError] = (0, import_react2.useState)(null);
  const mounted = (0, import_react2.useRef)(true);
  const inFlight = (0, import_react2.useRef)(false);
  const synced = (0, import_react2.useRef)(/* @__PURE__ */ new Set());
  const bookIdRef = (0, import_react2.useRef)(bookId);
  bookIdRef.current = bookId;
  const onBookUpdatedRef = (0, import_react2.useRef)(onBookUpdated);
  onBookUpdatedRef.current = onBookUpdated;
  const onBookCountRef = (0, import_react2.useRef)(onBookCount);
  onBookCountRef.current = onBookCount;
  const refresh = (0, import_react2.useCallback)(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await client.listGenerationJobs();
      if (!mounted.current) return;
      setJobs((current) => {
        const merged = new Map(next.map((job) => [job.id, job]));
        for (const job of current) {
          const known = merged.get(job.id);
          if (known === void 0) {
            merged.set(job.id, job);
            continue;
          }
          if (job.status !== "running" && known.status === "running") {
            merged.set(job.id, job);
            continue;
          }
          if (job.status === "running" && known.status === "running" && job.cancelling && !known.cancelling) {
            merged.set(job.id, { ...known, cancelling: true });
          }
        }
        return [...merged.values()].sort(byStartedAtDesc);
      });
      setError(null);
    } catch (failure) {
      if (!isAbortError(failure) && mounted.current) setError(errorMessage(failure));
    } finally {
      inFlight.current = false;
    }
  }, [client]);
  (0, import_react2.useEffect)(() => {
    mounted.current = true;
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);
  const hasRunning = jobs.some((job) => job.status === "running");
  (0, import_react2.useEffect)(() => {
    if (!hasRunning) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 1e3);
    return () => {
      window.clearInterval(timer);
    };
  }, [hasRunning, refresh]);
  const jobFor = (0, import_react2.useCallback)(
    (targetBookId, chapterIndex) => jobForChapter(jobs, targetBookId, chapterIndex),
    [jobs]
  );
  const start = (0, import_react2.useCallback)(async (targetBookId, chapterIndex) => {
    const request = { bookId: targetBookId, chapterIndex };
    if (sessionId !== void 0 && sessionId !== "") request.sessionId = sessionId;
    const job = await client.startGeneration(request);
    setJobs((current) => upsertJob(current, job));
    setError(null);
    return job;
  }, [client, sessionId]);
  const cancel = (0, import_react2.useCallback)(async (jobId) => {
    const job = await client.cancelGeneration(jobId);
    setJobs((current) => upsertJob(current, job));
    return job;
  }, [client]);
  const dismiss = (0, import_react2.useCallback)((jobId) => {
    setDismissed((current) => {
      if (current.has(jobId)) return current;
      const next = new Set(current);
      next.add(jobId);
      return next;
    });
  }, []);
  (0, import_react2.useEffect)(() => {
    const booksToRefresh = /* @__PURE__ */ new Set();
    for (const job of jobs) {
      if (job.status !== "success" || synced.current.has(job.id)) continue;
      synced.current.add(job.id);
      if (job.bookCardCount !== void 0) onBookCountRef.current(job.bookId, job.bookCardCount);
      if (bookIdRef.current === job.bookId) booksToRefresh.add(job.bookId);
    }
    for (const targetBookId of booksToRefresh) {
      void client.getBook(targetBookId).then((book) => {
        if (mounted.current) onBookUpdatedRef.current(book);
      }).catch((failure) => {
        if (!isAbortError(failure) && mounted.current) {
          setError(`\u5DF2\u751F\u6210\u5361\u7247\uFF0C\u4F46\u5237\u65B0\u4E66\u7C4D\u5931\u8D25\uFF1A${errorMessage(failure)}`);
        }
      });
    }
  }, [jobs, client]);
  return {
    jobs,
    runningCount: jobs.filter((job) => job.status === "running").length,
    dismissed,
    jobFor,
    start,
    cancel,
    dismiss,
    refresh,
    error
  };
}

// src/client/useStudyStats.ts
var import_react3 = require("react");

// src/shared/stats.ts
var STATS_WINDOW_DAYS = 30;
var HEAT_LEVELS = 4;
var DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
var WEEKDAY_LABELS = ["\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u65E5"];
function pad2(value) {
  return String(value).padStart(2, "0");
}
function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}
function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}
function dayKeyOf(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
function isDayKey(value) {
  if (typeof value !== "string" || !DAY_KEY_PATTERN.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}
function dateOfDayKey(day) {
  const date = new Date(0, 0, 1, 12);
  date.setFullYear(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  return date;
}
function addDaysKey(day, delta) {
  if (!isDayKey(day) || !Number.isFinite(delta)) return day;
  const date = dateOfDayKey(day);
  date.setDate(date.getDate() + Math.trunc(delta));
  return dayKeyOf(date);
}
function hasActivity(day) {
  return Number.isFinite(day.readingSeconds) && day.readingSeconds > 0 || Number.isFinite(day.cards) && day.cards > 0 || day.books.length > 0;
}
function heatLevel(day) {
  if (!hasActivity(day)) return 0;
  const seconds = Number.isFinite(day.readingSeconds) ? Math.max(0, day.readingSeconds) : 0;
  if (seconds < 300) return 1;
  if (seconds < 900) return 2;
  if (seconds < 1800) return 3;
  return 4;
}
function heatGrid(days, todayKey) {
  if (days.length === 0) return { columns: [], monthLabels: [], weekdayLabels: [...WEEKDAY_LABELS] };
  const first = days[0];
  const windowStart = first !== void 0 && isDayKey(first.day) ? first.day : addDaysKey(todayKey, -(days.length - 1));
  const last = days[days.length - 1];
  const windowEnd = last !== void 0 && isDayKey(last.day) ? last.day : todayKey;
  const startDate = dateOfDayKey(windowStart);
  const lead = (startDate.getDay() + 6) % 7;
  const gridStart = addDaysKey(windowStart, -lead);
  const byKey = /* @__PURE__ */ new Map();
  for (const day of days) {
    if (isDayKey(day.day)) byKey.set(day.day, day);
  }
  const columns = Math.ceil((lead + days.length) / 7);
  const grid = { columns: [], monthLabels: [], weekdayLabels: [...WEEKDAY_LABELS] };
  for (let column = 0; column < columns; column += 1) {
    const cells = [];
    for (let row = 0; row < 7; row += 1) {
      const key = addDaysKey(gridStart, column * 7 + row);
      const inWindow = key >= windowStart && key <= windowEnd;
      const day = inWindow ? byKey.get(key) ?? { day: key, readingSeconds: 0, cards: 0, books: [] } : null;
      cells.push({
        day,
        key: day === null ? null : key,
        isToday: day !== null && key === todayKey,
        level: day === null ? 0 : heatLevel(day)
      });
    }
    const firstKey = addDaysKey(gridStart, column * 7);
    const month = Number(firstKey.slice(5, 7));
    grid.columns.push(cells);
    grid.monthLabels.push(`${month}\u6708`);
  }
  return grid;
}

// src/client/stats.ts
var STATS_DEDUPE_KEY = "pdf2card.stats.v1";
var DEDUPE_VERSION = 1;
function isRecord3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function defaultStorage() {
  try {
    if (typeof localStorage === "undefined") return void 0;
    return localStorage;
  } catch {
    return void 0;
  }
}
function readDedupe(storage, day) {
  const empty = { version: DEDUPE_VERSION, day, cards: [], books: [] };
  if (storage === void 0) return empty;
  let raw;
  try {
    raw = storage.getItem(STATS_DEDUPE_KEY);
  } catch {
    return empty;
  }
  if (raw === null || raw.trim() === "") return empty;
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!isRecord3(value) || value.version !== DEDUPE_VERSION) return empty;
  if (typeof value.day !== "string" || !isDayKey(value.day) || value.day !== day) return empty;
  if (!Array.isArray(value.cards) || !value.cards.every((card) => typeof card === "string")) return empty;
  if (!Array.isArray(value.books)) return empty;
  const books = [];
  for (const entry of value.books) {
    if (!isRecord3(entry) || typeof entry.id !== "string" || typeof entry.title !== "string") return empty;
    if (entry.id === "") return empty;
    books.push({ id: entry.id, title: entry.title });
  }
  return { version: DEDUPE_VERSION, day, cards: [...value.cards], books };
}
function cardKey(bookId, chapterIndex, cardId) {
  return `${bookId}:${chapterIndex}:${cardId}`;
}
function toSeconds(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : 0;
}
function mergeBooks(current, incoming) {
  const books = current.map((book) => ({ ...book }));
  const index = /* @__PURE__ */ new Map();
  books.forEach((book, position) => {
    index.set(book.id, position);
  });
  for (const book of incoming) {
    const position = index.get(book.id);
    if (position === void 0) {
      index.set(book.id, books.length);
      books.push({ ...book });
    } else {
      books[position] = { ...book };
    }
  }
  return books;
}
function deltaOf(pending) {
  return {
    day: pending.day,
    ...pending.seconds > 0 ? { seconds: pending.seconds } : {},
    ...pending.cards > 0 ? { cards: pending.cards } : {},
    ...pending.books.length > 0 ? { books: pending.books.map((book) => ({ ...book })) } : {}
  };
}
function isEmptyDelta(delta) {
  return (delta.seconds ?? 0) === 0 && (delta.cards ?? 0) === 0 && (delta.books?.length ?? 0) === 0;
}
function createStatsRecorder(deps) {
  const storage = deps.storage ?? defaultStorage();
  const now = deps.now ?? (() => /* @__PURE__ */ new Date());
  let activeBook = null;
  let day = dayKeyOf(now());
  let seenCards = new Set(readDedupe(storage, day).cards);
  let pendingDay = null;
  const deferred = [];
  let chain = Promise.resolve();
  function syncDay() {
    const today = dayKeyOf(now());
    if (today === day) return day;
    if (pendingDay !== null && !isEmptyDelta(deltaOf(pendingDay))) deferred.push(deltaOf(pendingDay));
    pendingDay = null;
    const restored = readDedupe(storage, today);
    seenCards = new Set(restored.cards);
    day = today;
    const resumed = pendingDayFor(today);
    for (const book of restored.books) registerBook(resumed, book);
    if (activeBook !== null) registerBook(resumed, activeBook);
    return day;
  }
  function pendingDayFor(today) {
    if (pendingDay === null || pendingDay.day !== today) {
      pendingDay = { day: today, seconds: 0, cards: 0, books: [] };
    }
    return pendingDay;
  }
  function registerBook(pending, book) {
    const position = pending.books.findIndex((entry) => entry.id === book.id);
    if (position === -1) {
      pending.books.push({ id: book.id, title: book.title });
    } else {
      pending.books[position] = { id: book.id, title: book.title };
    }
  }
  function persistDedupe() {
    if (storage === void 0) return;
    const state = {
      version: DEDUPE_VERSION,
      day,
      cards: [...seenCards],
      books: (pendingDay?.day === day ? pendingDay.books : []).map((book) => ({ ...book }))
    };
    try {
      storage.setItem(STATS_DEDUPE_KEY, JSON.stringify(state));
    } catch {
    }
  }
  function mergeBack(delta) {
    const today = dayKeyOf(now());
    if (delta.day !== today) {
      deferred.unshift(delta);
      return;
    }
    const pending = pendingDayFor(today);
    pending.seconds += delta.seconds ?? 0;
    pending.cards += delta.cards ?? 0;
    pending.books = mergeBooks(pending.books, delta.books ?? []);
  }
  async function runFlush() {
    syncDay();
    for (let next = deferred[0]; next !== void 0; next = deferred[0]) {
      if (addDaysKey(next.day, 2) < day) {
        deferred.shift();
        continue;
      }
      persistDedupe();
      await deps.submit(next);
      deferred.shift();
    }
    const pending = pendingDay;
    if (pending === null) return;
    const delta = deltaOf(pending);
    if (isEmptyDelta(delta)) {
      pendingDay = null;
      return;
    }
    pendingDay = null;
    persistDedupe();
    try {
      await deps.submit(delta);
    } catch (error) {
      mergeBack(delta);
      throw error;
    }
  }
  function enqueue(operation) {
    const run = chain.then(operation, operation);
    chain = run.then(() => void 0, () => void 0);
    return run;
  }
  return {
    setActiveBook(book) {
      activeBook = book === null ? null : { id: book.id, title: book.title };
      syncDay();
      if (activeBook !== null) registerBook(pendingDayFor(day), activeBook);
    },
    addReadingSeconds(seconds) {
      const value = toSeconds(seconds);
      if (value === 0) return;
      syncDay();
      if (activeBook === null) return;
      const pending = pendingDayFor(day);
      pending.seconds += value;
      registerBook(pending, activeBook);
    },
    markCard(chapterIndex, cardId) {
      if (activeBook === null) return;
      if (!Number.isInteger(chapterIndex) || chapterIndex < 0) return;
      if (typeof cardId !== "string" || cardId.trim() === "") return;
      syncDay();
      const pending = pendingDayFor(day);
      registerBook(pending, activeBook);
      const key = cardKey(activeBook.id, chapterIndex, cardId);
      if (seenCards.has(key)) return;
      seenCards.add(key);
      pending.cards += 1;
    },
    pending() {
      syncDay();
      if (pendingDay === null) return null;
      const delta = deltaOf(pendingDay);
      return isEmptyDelta(delta) ? null : delta;
    },
    flush() {
      return enqueue(runFlush);
    }
  };
}

// src/client/useStudyStats.ts
var STUDY_STATS_TICK_MS = 15e3;
var STUDY_STATS_IDLE_MS = 3 * 6e4;
var STUDY_STATS_FLUSH_MS = 500;
var STUDY_STATS_FLUSH_SECONDS = 60;
var STUDY_STATS_REFRESH_MS = 6e4;
var TICK_SECONDS = STUDY_STATS_TICK_MS / 1e3;
var HOST_OUTDATED_CODE = "host-outdated";
var READ_FAILURE_MESSAGE = "\u7EDF\u8BA1\u6682\u65F6\u8BFB\u53D6\u5931\u8D25\uFF0C\u4E0D\u5F71\u54CD\u9605\u8BFB\u3002";
var SAVE_FAILURE_MESSAGE = "\u9605\u8BFB\u8BB0\u5F55\u6682\u65F6\u6CA1\u80FD\u4FDD\u5B58\uFF0C\u4E0B\u6B21\u4F1A\u81EA\u52A8\u91CD\u8BD5\u3002";
function bookKeyOf(book) {
  return book === null ? null : `${book.id}\0${book.title}`;
}
function messageOf(failure, fallback) {
  if (failure instanceof Pdf2cardApiError && failure.code === HOST_OUTDATED_CODE) {
    return failure.message;
  }
  return fallback;
}
function useStudyStats({ api, book }) {
  const [stats, setStats] = (0, import_react3.useState)(null);
  const [loading, setLoading] = (0, import_react3.useState)(true);
  const [refreshing, setRefreshing] = (0, import_react3.useState)(false);
  const [failure, setFailure] = (0, import_react3.useState)(null);
  const apiRef = (0, import_react3.useRef)(api);
  apiRef.current = api;
  const bookRef = (0, import_react3.useRef)(book);
  bookRef.current = book;
  const recorderRef = (0, import_react3.useRef)(null);
  const statsRef = (0, import_react3.useRef)(null);
  const failureRef = (0, import_react3.useRef)(null);
  const mounted = (0, import_react3.useRef)(true);
  const readAbort = (0, import_react3.useRef)(null);
  const quietQueued = (0, import_react3.useRef)(false);
  const flushTimer = (0, import_react3.useRef)(null);
  const lastInteractionAt = (0, import_react3.useRef)(Date.now());
  const previousBookKey = (0, import_react3.useRef)(null);
  function ensureRecorder() {
    if (recorderRef.current === null) {
      recorderRef.current = createStatsRecorder({
        submit: async (delta) => {
          await apiRef.current.addStats(delta);
        }
      });
    }
    return recorderRef.current;
  }
  function showFailure(message, source) {
    const next = { message, source };
    failureRef.current = next;
    if (mounted.current) setFailure(next);
  }
  function clearFailure(source) {
    if (failureRef.current?.source !== source) return;
    failureRef.current = null;
    if (mounted.current) setFailure(null);
  }
  async function readStats(quiet) {
    if (quiet && readAbort.current !== null) {
      quietQueued.current = true;
      return;
    }
    readAbort.current?.abort();
    const controller = new AbortController();
    readAbort.current = controller;
    if (!quiet && mounted.current) {
      setLoading(true);
      setRefreshing(true);
    }
    try {
      const next = await apiRef.current.getStats(STATS_WINDOW_DAYS, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      statsRef.current = next;
      setStats(next);
      clearFailure("read");
    } catch (error2) {
      if (controller.signal.aborted || isAbortError(error2) || !mounted.current) return;
      if (quiet && statsRef.current !== null) return;
      showFailure(messageOf(error2, READ_FAILURE_MESSAGE), "read");
    } finally {
      if (mounted.current && readAbort.current === controller) {
        readAbort.current = null;
        setLoading(false);
        setRefreshing(false);
        if (quietQueued.current) {
          quietQueued.current = false;
          void readStats(true);
        }
      }
    }
  }
  async function flushNow(options = {}) {
    const recorder = recorderRef.current;
    if (recorder === null) return;
    try {
      await recorder.flush();
      if (!mounted.current) return;
      clearFailure("submit");
      if (options.refresh !== false) await readStats(true);
    } catch (error2) {
      if (isAbortError(error2) || !mounted.current) return;
      showFailure(messageOf(error2, SAVE_FAILURE_MESSAGE), "submit");
    }
  }
  function scheduleFlush() {
    if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
    flushTimer.current = window.setTimeout(() => {
      flushTimer.current = null;
      void flushNow();
    }, STUDY_STATS_FLUSH_MS);
  }
  function runOnce() {
    if (document.visibilityState !== "visible") return;
    const active = bookRef.current;
    if (active === null) return;
    if (Date.now() - lastInteractionAt.current >= STUDY_STATS_IDLE_MS) return;
    const recorder = ensureRecorder();
    recorder.setActiveBook(active);
    recorder.addReadingSeconds(TICK_SECONDS);
    const pending = recorder.pending();
    if (pending !== null && (pending.seconds ?? 0) >= STUDY_STATS_FLUSH_SECONDS) scheduleFlush();
  }
  const refresh = (0, import_react3.useCallback)(() => {
    void readStats(false);
  }, []);
  const markCard = (0, import_react3.useCallback)((chapterIndex, cardId) => {
    const active = bookRef.current;
    if (active === null) return;
    const recorder = ensureRecorder();
    recorder.setActiveBook(active);
    recorder.markCard(chapterIndex, cardId);
    scheduleFlush();
  }, []);
  const retry = (0, import_react3.useCallback)(() => {
    failureRef.current = null;
    setFailure(null);
    void flushNow({ refresh: false });
    void readStats(false);
  }, []);
  const dismiss = (0, import_react3.useCallback)(() => {
    failureRef.current = null;
    setFailure(null);
  }, []);
  const bookKey = bookKeyOf(book);
  (0, import_react3.useEffect)(() => {
    const recorder = ensureRecorder();
    recorder.setActiveBook(bookRef.current);
    if (bookRef.current !== null) lastInteractionAt.current = Date.now();
    if (previousBookKey.current !== null && previousBookKey.current !== bookKey) {
      void flushNow();
    }
    previousBookKey.current = bookKey;
  }, [bookKey]);
  (0, import_react3.useEffect)(() => {
    mounted.current = true;
    void readStats(false);
    const interactionEvents = ["pointerdown", "keydown", "wheel", "scroll"];
    const onInteraction = () => {
      lastInteractionAt.current = Date.now();
    };
    const listen = (remove) => {
      for (const name of interactionEvents) {
        const options = { passive: true, capture: true };
        if (remove) window.removeEventListener(name, onInteraction, options);
        else window.addEventListener(name, onInteraction, options);
      }
    };
    listen(false);
    const onPageHide = () => {
      void flushNow({ refresh: false });
    };
    window.addEventListener("pagehide", onPageHide);
    const tickTimer = window.setInterval(runOnce, STUDY_STATS_TICK_MS);
    const refreshTimer = window.setInterval(() => {
      if (bookRef.current === null) return;
      void readStats(true);
    }, STUDY_STATS_REFRESH_MS);
    return () => {
      mounted.current = false;
      listen(true);
      window.removeEventListener("pagehide", onPageHide);
      window.clearInterval(tickTimer);
      window.clearInterval(refreshTimer);
      if (flushTimer.current !== null) {
        window.clearTimeout(flushTimer.current);
        flushTimer.current = null;
      }
      readAbort.current?.abort();
      readAbort.current = null;
      void flushNow({ refresh: false });
      recorderRef.current = null;
    };
  }, []);
  const error = failure === null ? null : { message: failure.message, retry, dismiss };
  return { stats, loading, refreshing, error, refresh, markCard };
}

// src/client/components/Bookshelf.tsx
var import_react4 = require("react");

// src/client/format.ts
var dateFormatter = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" });
var yearFormatter = new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "numeric" });
function bookMeta(book) {
  return `${book.chapterCount} \u7AE0 \xB7 ${book.cardCount} \u5F20\u5361 \xB7 ${book.pageCount} \u9875`;
}
function formatImportedDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "\u65E5\u671F\u672A\u77E5";
  const now = /* @__PURE__ */ new Date();
  return date.getFullYear() === now.getFullYear() ? `${dateFormatter.format(date)} \u5BFC\u5165` : `${yearFormatter.format(date)} \u5BFC\u5165`;
}
function progressOf(book, progress) {
  if (progress === void 0) return { percent: 0, label: "\u672A\u5F00\u59CB", started: false };
  const chapters = Math.max(1, book.chapterCount);
  const percent = Math.min(100, Math.max(1, Math.round((progress.chapterIndex + 1) / chapters * 100)));
  return { percent, label: `\u5DF2\u8BFB ${percent}%`, started: true };
}
function chapterLabel(chapter, total) {
  return `\u7B2C ${chapter.index} / ${total} \u7AE0 \xB7 ${chapter.title}`;
}
function formatCount(value) {
  return new Intl.NumberFormat("zh-CN").format(value);
}
function formatStatsDuration(seconds) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.trunc(seconds)) : 0;
  if (value < 60) return "\u4E0D\u5230 1 \u5206\u949F";
  if (value < 3600) return `${Math.floor(value / 60)} \u5206\u949F`;
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor(value % 3600 / 60);
  return minutes === 0 ? `${hours} \u5C0F\u65F6` : `${hours} \u5C0F\u65F6 ${minutes} \u5206`;
}
var DAY_KEY_PATTERN2 = /^(\d{4})-(\d{2})-(\d{2})$/;
function formatDayLabel(day) {
  if (!isDayKey(day)) return day;
  const match = DAY_KEY_PATTERN2.exec(day);
  if (match === null) return day;
  const month = match[2];
  const date = match[3];
  if (month === void 0 || date === void 0) return day;
  return `${Number(month)}\u6708${Number(date)}\u65E5`;
}
function sameTitle(a, b) {
  const normalize = (text) => text.replace(/\s+/g, "").toLocaleLowerCase();
  return normalize(a) === normalize(b);
}
function coverInitial(title) {
  const chars = Array.from(title.trim());
  return (chars[0] ?? "\u4E66").toLocaleUpperCase();
}
var COVER_PALETTES = [
  { from: "#476452", to: "#26382e" },
  { from: "#7b5f42", to: "#45301f" },
  { from: "#4d5e6d", to: "#2a353f" },
  { from: "#6d5864", to: "#392d36" }
];
function coverPalette(seed) {
  let hash = 0;
  for (const character of seed) {
    hash = Math.imul(hash, 31) + (character.codePointAt(0) ?? 0) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length] ?? { from: "#476452", to: "#26382e" };
}

// src/client/icons.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};
function Glyph({
  size = 16,
  className,
  children,
  filled = false
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "svg",
    {
      className,
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      ...filled ? { fill: "currentColor" } : STROKE,
      "aria-hidden": "true",
      focusable: "false",
      children
    }
  );
}
function ShelfIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 6.4C10.3 5 8 4.5 5.4 4.8c-.5 0-.9.5-.9 1v11.1c0 .6.5 1 1.1.9 2.4-.2 4.6.3 6.4 1.6 1.8-1.3 4-1.8 6.4-1.6.6.1 1.1-.3 1.1-.9V5.8c0-.5-.4-1-.9-1C16 4.5 13.7 5 12 6.4Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 6.4v12.7" })
  ] });
}
function BackIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M15 5l-7 7 7 7" }) });
}
function ChevronLeftIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M14.5 6.5 9 12l5.5 5.5" }) });
}
function ChevronRightIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m9.5 6.5 5.5 5.5-5.5 5.5" }) });
}
function ChevronDownIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6.5 9.5 5.5 5.5 5.5-5.5" }) });
}
function UploadIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 15V4.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m7.5 8.5 4.5-4.5 4.5 4.5" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 15.5v2.2a1.8 1.8 0 0 0 1.8 1.8h11.4a1.8 1.8 0 0 0 1.8-1.8v-2.2" })
  ] });
}
function TrashIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 7h15" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.5 7l.8 11.2c0 .5.4.8.9.8h7.6c.5 0 .9-.3.9-.8L17.5 7" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10 10.5v5M14 10.5v5" })
  ] });
}
function CloseIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m6.5 6.5 11 11M17.5 6.5l-11 11" }) });
}
function AlertIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 4.5 2.9 20h18.2L12 4.5Z" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M12 10v4.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "12", cy: "17.2", r: "0.9", fill: "currentColor", stroke: "none" })
  ] });
}
function CardIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "4.2", y: "6.2", width: "12.4", height: "14.2", rx: "1.8" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M8 4.2h9.8a2 2 0 0 1 2 2v11.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.6 10.6h5.6M7.6 14h3.8" })
  ] });
}
function TextIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 5.5h14M5 10h14M5 14.5h9.5M5 19h11.5" }) });
}
function ArrowRightIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M4.5 12h14" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m13.5 7 5 5-5 5" })
  ] });
}
function CheckIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Glyph, { ...props, children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "m5 12.5 4.2 4.2L19 6.8" }) });
}
function RefreshIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5.4 10.4a7.1 7.1 0 0 1 12-3.6" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M17.2 3.6v3.6h-3.6" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M18.6 13.6a7.1 7.1 0 0 1-12 3.6" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M6.8 20.4v-3.6h3.6" })
  ] });
}
function TaskIcon(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(Glyph, { ...props, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M5 6.5h14M5 11h9.5M5 15.5h6" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "16.5", cy: "16.4", r: "3.3" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M16.5 14.8v1.8l1.2.8" })
  ] });
}

// src/client/components/Bookshelf.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function Bookshelf({
  books,
  status,
  loadError,
  notice,
  importing,
  openingId,
  deletingId,
  tasksRunning,
  tasksTotal,
  onOpenTasks,
  onImport,
  onRetry,
  onOpen,
  onDelete,
  onDismissNotice,
  statsPanel
}) {
  const inputRef = (0, import_react4.useRef)(null);
  const progressState = readProgressState();
  const pickFile = (0, import_react4.useCallback)(() => {
    if (importing) return;
    inputRef.current?.click();
  }, [importing]);
  const onInputChange = (0, import_react4.useCallback)((event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file !== void 0) onImport(file);
  }, [onImport]);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-shelf", children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("header", { className: "p2c-shelf-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-shelf-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h2", { className: "p2c-shelf-title", children: "\u4E66\u67B6" }),
        status === "ready" && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-count", children: [
          books.length,
          " \u672C"
        ] })
      ] }),
      tasksTotal > 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: `p2c-task-trigger p2c-shelf-task${tasksRunning > 0 ? " is-running" : ""}`,
          onClick: onOpenTasks,
          "aria-label": tasksRunning > 0 ? `\u751F\u6210\u4EFB\u52A1\uFF0C${tasksRunning} \u4E2A\u8FDB\u884C\u4E2D` : `\u751F\u6210\u4EFB\u52A1\uFF0C\u5171 ${tasksTotal} \u9879`,
          title: "\u751F\u6210\u4EFB\u52A1",
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(TaskIcon, { size: 15 }),
            tasksRunning > 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-task-badge", children: tasksRunning }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-task-count", children: tasksTotal })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
        "button",
        {
          type: "button",
          className: "p2c-btn p2c-btn-primary",
          onClick: pickFile,
          disabled: importing,
          "aria-label": "\u5BFC\u5165 PDF",
          children: [
            importing ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-spinner", "aria-hidden": "true" }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(UploadIcon, { size: 13 }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: importing ? "\u89E3\u6790\u4E2D" : "\u5BFC\u5165 PDF" })
          ]
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        "input",
        {
          ref: inputRef,
          className: "p2c-file-input",
          type: "file",
          accept: "application/pdf,.pdf",
          tabIndex: -1,
          "aria-hidden": "true",
          onChange: onInputChange
        }
      )
    ] }),
    notice !== null && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "p2c-shelf-notice", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-banner p2c-banner-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(AlertIcon, { size: 14 }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-banner-body", children: notice.message }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-banner-actions", children: [
        notice.retry !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: notice.retry, children: "\u91CD\u8BD5" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onDismissNotice, "aria-label": "\u5173\u95ED\u63D0\u793A", children: "\u5173\u95ED" })
      ] })
    ] }) }),
    statsPanel !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "p2c-shelf-stats", children: statsPanel }),
    status === "loading" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "p2c-shelf-scroll", "aria-busy": "true", "aria-label": "\u6B63\u5728\u8BFB\u53D6\u4E66\u67B6", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "p2c-skeleton-list", children: [0, 1, 2].map((index) => /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-skeleton-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-skeleton-cover" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-skeleton-lines", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-skeleton-line is-title" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-skeleton-line is-author" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-skeleton-line is-meta" })
      ] })
    ] }, index)) }) }) : status === "error" ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-error-panel", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-error-icon", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(AlertIcon, { size: 18 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "p2c-error-title", children: "\u4E66\u67B6\u8BFB\u53D6\u5931\u8D25" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "p2c-error-detail", children: loadError ?? "\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onRetry, children: "\u91CD\u65B0\u52A0\u8F7D" })
    ] }) : books.length === 0 && !importing ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-empty-intro", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-empty-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(ShelfIcon, { size: 22 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: "p2c-empty-title", children: "\u8FD8\u6CA1\u6709\u5BFC\u5165 PDF" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "p2c-empty-note", children: "\u5BFC\u5165\u4E00\u672C\u4E66\uFF0C\u81EA\u52A8\u62C6\u7AE0\u5E76\u751F\u6210\u5361\u7247\u3002\u4E5F\u53EF\u4EE5\u968F\u65F6\u5207\u5230\u539F\u6587\u5BF9\u7167\u9605\u8BFB\u3002" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Dropzone, { disabled: importing, onPick: pickFile, onFile: onImport })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-shelf-scroll", children: [
      importing && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-import-banner", role: "status", "aria-live": "polite", children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-spinner", "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { style: { flex: "1 1 auto", minWidth: 0 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: "\u6B63\u5728\u89E3\u6790 PDF\uFF0C\u62C6\u7AE0\u5E76\u751F\u6210\u5361\u7247\u2026" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u8BF7\u4FDD\u6301\u6B64\u6807\u7B7E\u9875\u6253\u5F00" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "p2c-import-track" })
        ] })
      ] }),
      books.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("ul", { className: "p2c-book-list", "aria-label": "\u56FE\u4E66\u5217\u8868", children: books.map((book) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
        BookRow,
        {
          book,
          progress: progressState.books[book.id],
          opening: openingId === book.id,
          deleting: deletingId === book.id,
          onOpen,
          onDelete
        },
        book.id
      )) }),
      importing ? null : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Dropzone, { compact: true, disabled: importing, onPick: pickFile, onFile: onImport }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("p", { className: "p2c-shelf-foot", children: "\u9605\u8BFB\u8FDB\u5EA6\u53EA\u4FDD\u5B58\u5728\u672C\u673A\u6D4F\u89C8\u5668" })
    ] })
  ] });
}
function Dropzone({
  compact = false,
  disabled,
  onPick,
  onFile
}) {
  const [dragging, setDragging] = (0, import_react4.useState)(false);
  const dragDepth = (0, import_react4.useRef)(0);
  (0, import_react4.useEffect)(() => {
    if (!disabled) return;
    dragDepth.current = 0;
    setDragging(false);
  }, [disabled]);
  const onDragEnter = (event) => {
    event.preventDefault();
    dragDepth.current += 1;
    if (!disabled) setDragging(true);
  };
  const onDragLeave = (event) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDragOver = (event) => {
    event.preventDefault();
  };
  const onDrop = (event) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (file !== void 0) onFile(file);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "button",
    {
      type: "button",
      className: `p2c-dropzone${compact ? " p2c-dropzone-compact" : ""}${dragging ? " is-drag" : ""}`,
      onClick: onPick,
      onDragEnter,
      onDragLeave,
      onDragOver,
      onDrop,
      disabled,
      "aria-label": compact ? "\u7EE7\u7EED\u5BFC\u5165 PDF" : "\u5BFC\u5165 PDF\uFF1A\u62D6\u5165\u6587\u4EF6\u6216\u70B9\u51FB\u9009\u62E9",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-drop-icon", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(UploadIcon, { size: compact ? 14 : 18 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-drop-title", children: compact ? "\u62D6\u5165\u6216\u70B9\u51FB\u7EE7\u7EED\u5BFC\u5165 PDF" : "\u62D6\u5165 PDF\uFF0C\u6216\u70B9\u51FB\u9009\u62E9\u6587\u4EF6" }),
        compact ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-drop-note", children: "\u672C\u673A\u89E3\u6790" }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-drop-note", children: "PDF \u4EC5\u5728\u672C\u673A\u89E3\u6790\uFF0C\u4E0D\u4F1A\u4E0A\u4F20\u5230\u5916\u90E8\u670D\u52A1\u3002\u652F\u6301\u62D6\u653E\u6216\u6587\u4EF6\u9009\u62E9\u3002" })
      ]
    }
  );
}
function BookRow({
  book,
  progress,
  opening,
  deleting,
  onOpen,
  onDelete
}) {
  const [confirming, setConfirming] = (0, import_react4.useState)(false);
  const cancelRef = (0, import_react4.useRef)(null);
  const deleteButtonRef = (0, import_react4.useRef)(null);
  const wasConfirming = (0, import_react4.useRef)(false);
  const palette = coverPalette(book.id);
  const reading = progressOf(book, progress);
  (0, import_react4.useEffect)(() => {
    if (confirming) {
      wasConfirming.current = true;
      cancelRef.current?.focus();
    } else if (wasConfirming.current) {
      wasConfirming.current = false;
      deleteButtonRef.current?.focus();
    }
  }, [confirming]);
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "li",
    {
      className: `p2c-book${confirming ? " is-confirming" : ""}${deleting ? " is-busy" : ""}`,
      "aria-busy": deleting,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "p2c-book-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "button",
            {
              type: "button",
              className: "p2c-book-open",
              onClick: () => onOpen(book.id),
              disabled: opening || deleting,
              "aria-label": `\u6253\u5F00\u300A${book.title}\u300B`,
              title: book.title,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                  "span",
                  {
                    className: "p2c-cover",
                    "aria-hidden": "true",
                    style: { backgroundImage: `linear-gradient(155deg, ${palette.from}, ${palette.to})` },
                    children: coverInitial(book.title)
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-book-main", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-book-title", children: book.title }),
                  book.author !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-book-author", children: book.author }),
                  opening ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-book-meta p2c-book-opening", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-spinner", "aria-hidden": "true" }),
                    "\u6253\u5F00\u4E2D\u2026"
                  ] }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-book-meta", children: bookMeta(book) }),
                  /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-book-foot", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-book-progress", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                        "span",
                        {
                          className: "p2c-progress-track",
                          role: "progressbar",
                          "aria-label": `\u300A${book.title}\u300B\u9605\u8BFB\u8FDB\u5EA6`,
                          "aria-valuemin": 0,
                          "aria-valuemax": 100,
                          "aria-valuenow": reading.percent,
                          children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-progress-fill", style: { width: `${reading.percent}%` } })
                        }
                      ),
                      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: `p2c-progress-label${reading.started ? "" : " is-idle"}`, children: reading.label })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "p2c-book-date", title: book.importedAt, children: formatImportedDate(book.importedAt) })
                  ] })
                ] })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "button",
            {
              ref: deleteButtonRef,
              type: "button",
              className: "p2c-icon-btn p2c-book-delete",
              onClick: () => setConfirming(true),
              disabled: deleting,
              "aria-label": `\u5220\u9664\u300A${book.title}\u300B`,
              title: "\u5220\u9664",
              children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(TrashIcon, { size: 14 })
            }
          )
        ] }),
        confirming && /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
          "div",
          {
            className: "p2c-delete-confirm",
            role: "group",
            "aria-label": `\u786E\u8BA4\u5220\u9664\u300A${book.title}\u300B`,
            onKeyDown: (event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              setConfirming(false);
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-delete-confirm-text", children: [
                "\u5220\u9664\u300A",
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: book.title }),
                "\u300B\u53CA\u5176\u5361\u7247\uFF1F"
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "p2c-delete-actions", children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                  "button",
                  {
                    ref: cancelRef,
                    type: "button",
                    className: "p2c-btn",
                    onClick: () => setConfirming(false),
                    disabled: deleting,
                    children: "\u53D6\u6D88"
                  }
                ),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
                  "button",
                  {
                    type: "button",
                    className: "p2c-btn p2c-danger-btn",
                    onClick: () => {
                      setConfirming(false);
                      onDelete(book.id);
                    },
                    disabled: deleting,
                    children: deleting ? "\u5220\u9664\u4E2D\u2026" : "\u5220\u9664"
                  }
                )
              ] })
            ]
          }
        )
      ]
    }
  );
}

// src/client/components/GenerationTasks.tsx
var import_react5 = require("react");

// src/client/components/GenerationPanel.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function chapterDeck(chapter) {
  const cards = chapter.cards;
  if (cards.length === 0) return "auto";
  if (cards.every((card) => card.origin === "auto")) return "auto";
  if (cards.every((card) => card.origin === "curated")) return "curated";
  if (cards.every((card) => card.origin === "llm")) return "llm";
  return "mixed";
}
function chapterChars(chapter) {
  return chapter.blocks.reduce((total, block) => total + block.text.length, 0);
}
function formatElapsed(ms) {
  const seconds = Math.max(0, ms) / 1e3;
  if (seconds < 10) return `${seconds.toFixed(1)} \u79D2`;
  return `${Math.round(seconds)} \u79D2`;
}
function successDetail(meta2) {
  const parts = [`${meta2.provider} / ${meta2.model}`, formatElapsed(meta2.elapsedMs)];
  if (meta2.repaired) parts.push("\u4FEE\u590D 1 \u8F6E");
  if (meta2.dropped > 0) parts.push(`\u4E22\u5F03 ${meta2.dropped} \u5F20`);
  if (meta2.truncated) parts.push("\u6B63\u6587\u5DF2\u622A\u65AD");
  return parts;
}
function runningPanel(state, onCancelRun, onOpenTasks) {
  const job = state.job;
  const elapsed = state.pending ? 0 : job?.elapsedMs ?? 0;
  const cancelling = job?.cancelling === true;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-running", role: "status", "aria-live": "polite", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-row", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-spinner", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-text", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-title", children: state.pending ? "\u6B63\u5728\u521B\u5EFA\u540E\u53F0\u4EFB\u52A1\u2026" : "\u6B63\u5728\u540E\u53F0\u751F\u6210\u7CBE\u8BFB\u5361\u2026" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub", children: state.pending ? "\u5F53\u524D DSH \u6A21\u578B \xB7 \u5F88\u5FEB\u5F00\u59CB" : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
          "\u5F53\u524D DSH \u6A21\u578B \xB7 \u5DF2\u7528 ",
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-elapsed", children: Math.round(elapsed / 1e3) }),
          " \u79D2",
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-hint", children: " \xB7 \u901A\u5E38\u9700\u8981 30\u2013120 \u79D2" })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-tasknote", children: "\u53EF\u4EE5\u5207\u5230\u522B\u7684\u7AE0\u8282\u6216\u56DE\u5230\u4E66\u67B6\uFF0C\u751F\u6210\u4F1A\u5728\u540E\u53F0\u7EE7\u7EED\u3002" })
      ] }),
      !state.pending && job !== null && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "button",
        {
          type: "button",
          className: "p2c-text-btn",
          onClick: onCancelRun,
          disabled: cancelling,
          children: cancelling ? "\u53D6\u6D88\u4E2D\u2026" : "\u53D6\u6D88"
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "p2c-gen-track", "aria-hidden": "true" }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("button", { type: "button", className: "p2c-gen-tasklink", onClick: onOpenTasks, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(TaskIcon, { size: 12 }),
      "\u67E5\u770B\u751F\u6210\u4EFB\u52A1"
    ] })
  ] });
}
function GenerationPanel({
  chapter,
  view,
  onStart,
  onConfirm,
  onCancelConfirm,
  onCancelRun,
  onRetry,
  onRegenerate,
  onDismiss,
  onOpenTasks
}) {
  const deck = chapterDeck(chapter);
  const chars = chapterChars(chapter);
  const job = view.job;
  if (view.confirming) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-confirm", role: "group", "aria-label": "\u786E\u8BA4\u751F\u6210\u7CBE\u8BFB\u5361", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "p2c-gen-title", children: "\u7528\u5F53\u524D DSH \u6A21\u578B\u91CD\u5199\u8FD9\u4E00\u7AE0\uFF1F" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "p2c-gen-copy", children: [
        "\u4F1A\u628A\u7B2C ",
        chapter.index,
        " \u7AE0\u6B63\u6587\uFF08\u7EA6 ",
        formatCount(chars),
        " \u5B57\uFF09\u53D1\u9001\u7ED9\u5F53\u524D DSH \u6A21\u578B\uFF0C \u751F\u6210 4\u20138 \u5F20\u95EE\u7B54\u7CBE\u8BFB\u5361\u3002\u539F\u6765\u8FD9\u4E00\u7AE0\u7684\u901F\u8BFB\u5361\u4F1A\u88AB\u66FF\u6362\u3002"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("p", { className: "p2c-gen-privacy", children: "\u751F\u6210\u4F1A\u5728\u540E\u53F0\u8FDB\u884C\uFF0C\u5207\u5230\u522B\u7684\u7AE0\u8282\u6216\u56DE\u5230\u4E66\u67B6\u90FD\u4E0D\u4F1A\u4E2D\u65AD\uFF1B\u7A0D\u540E\u53EF\u5728\u300C\u751F\u6210\u4EFB\u52A1\u300D\u91CC\u67E5\u770B\u7ED3\u679C\u3002 \u53EA\u53D1\u9001\u672C\u7AE0\u6587\u5B57\uFF0CPDF \u6587\u4EF6\u3001\u9605\u8BFB\u8FDB\u5EA6\u548C\u7B14\u8BB0\u90FD\u7559\u5728\u672C\u673A\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-btn", onClick: onCancelConfirm, children: "\u53D6\u6D88" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onConfirm, children: "\u5F00\u59CB\u751F\u6210" })
      ] })
    ] });
  }
  if (view.pending || job?.status === "running") {
    return runningPanel(view, onCancelRun, onOpenTasks);
  }
  if (job?.status === "success" && view.error === null) {
    const meta2 = job.meta;
    const detail = meta2 === null || meta2 === void 0 ? [] : successDetail(meta2);
    const warnings = meta2?.warnings ?? [];
    const count = job.chapterCardCount ?? chapter.cards.length;
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-success", role: "status", "aria-live": "polite", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CheckIcon, { size: 13 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "p2c-gen-title", children: [
            "\u5DF2\u751F\u6210 ",
            count,
            " \u5F20\u95EE\u7B54\u7CBE\u8BFB\u5361"
          ] }),
          detail.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub", children: detail.join(" \xB7 ") }),
          warnings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub p2c-gen-warnings", children: warnings.join(" \xB7 ") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onOpenTasks, children: "\u751F\u6210\u4EFB\u52A1" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onDismiss, children: "\u5173\u95ED" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onRegenerate, children: "\u91CD\u65B0\u751F\u6210" })
      ] })
    ] });
  }
  if (job?.status === "cancelled" && view.error === null) {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-cancelled", role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CardIcon, { size: 13 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-title", children: "\u5DF2\u53D6\u6D88\u540E\u53F0\u751F\u6210" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub", children: "\u8FD9\u4E00\u7AE0\u539F\u6709\u7684\u901F\u8BFB\u5361\u4FDD\u6301\u4E0D\u53D8\u3002" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onDismiss, children: "\u5173\u95ED" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onRetry, children: "\u91CD\u65B0\u751F\u6210" })
      ] })
    ] });
  }
  if (job?.status === "error" || view.error !== null) {
    const message = view.error ?? job?.error?.message ?? "\u8BF7\u7A0D\u540E\u518D\u8BD5\u3002";
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(AlertIcon, { size: 13 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-text", children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-title", children: "\u751F\u6210\u5931\u8D25" }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub", children: message }),
          job?.error?.code !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "p2c-gen-sub p2c-gen-code", children: [
            "\u9519\u8BEF\u7801\uFF1A",
            job.error.code
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onOpenTasks, children: "\u751F\u6210\u4EFB\u52A1" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onDismiss, children: "\u5173\u95ED" }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onRetry, children: "\u91CD\u8BD5" })
      ] })
    ] });
  }
  if (deck === "curated") {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-badges", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-chapter-badge is-curated", children: "\u624B\u5199\u7CBE\u8BFB" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "p2c-chapter-badge-note", children: [
        chapter.cards.length,
        " \u5F20\u95EE\u7B54\u7CBE\u8BFB\u5361"
      ] })
    ] });
  }
  if (deck === "llm") {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "p2c-gen-badges", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-chapter-badge is-llm", children: "\u6A21\u578B\u7CBE\u8BFB" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "p2c-chapter-badge-note", children: [
        chapter.cards.length,
        " \u5F20\u95EE\u7B54\u7CBE\u8BFB\u5361"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-text-btn p2c-gen-regenerate", onClick: onRegenerate, children: "\u91CD\u65B0\u751F\u6210" })
    ] });
  }
  if (deck === "auto") {
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: "p2c-gen p2c-gen-callout", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-icon", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CardIcon, { size: 14 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "p2c-gen-text", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "p2c-gen-title", children: [
        "\u8FD9\u7AE0\u8FD8\u662F\u901F\u8BFB\u5361 \xB7 ",
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "p2c-gen-sub-inline", children: "\u7528\u5F53\u524D\u6A21\u578B\u751F\u6210 4\u20138 \u5F20\u95EE\u7B54\u7CBE\u8BFB\u5361" })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onStart, children: "\u751F\u6210\u7CBE\u8BFB\u5361" })
    ] });
  }
  return null;
}

// src/client/components/GenerationTasks.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var STATUS_LABEL = {
  running: "\u751F\u6210\u4E2D",
  success: "\u5DF2\u5B8C\u6210",
  error: "\u5931\u8D25",
  cancelled: "\u5DF2\u53D6\u6D88"
};
function timeOf(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}
function chapterLabel2(job) {
  return `\u7B2C ${job.chapterIndex + 1} \u7AE0 \xB7 ${job.chapterTitle}`;
}
function jobMeta(job) {
  const parts = [];
  if (job.status === "running") {
    parts.push(job.cancelling ? "\u6B63\u5728\u53D6\u6D88\u2026" : `\u5DF2\u7528 ${formatElapsed(job.elapsedMs)}`);
  } else {
    parts.push(formatElapsed(job.elapsedMs));
  }
  if (job.chapterCardCount !== void 0) parts.push(`${job.chapterCardCount} \u5F20\u5361`);
  if (job.meta !== void 0) parts.push(`${job.meta.provider} / ${job.meta.model}`);
  return parts.join(" \xB7 ");
}
function GenerationTasks({
  open,
  jobs,
  error,
  onClose,
  onCancel,
  onOpenJob
}) {
  const closeRef = (0, import_react5.useRef)(null);
  (0, import_react5.useEffect)(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);
  if (!open) return null;
  const running = jobs.filter((job) => job.status === "running").length;
  const ordered = [...jobs].sort((left, right) => {
    if (left.status === "running" !== (right.status === "running")) {
      return left.status === "running" ? -1 : 1;
    }
    return Date.parse(right.startedAt) - Date.parse(left.startedAt);
  });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "p2c-task-overlay", role: "presentation", onMouseDown: onClose, children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
    "aside",
    {
      className: "p2c-task-panel",
      role: "dialog",
      "aria-modal": "false",
      "aria-labelledby": "p2c-task-title",
      onMouseDown: (event) => {
        event.stopPropagation();
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("header", { className: "p2c-task-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "p2c-task-mark", "aria-hidden": "true", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(TaskIcon, { size: 16 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "p2c-task-heading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h3", { className: "p2c-task-title", id: "p2c-task-title", children: "\u751F\u6210\u4EFB\u52A1" }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-sub", children: running > 0 ? `${running} \u4E2A\u5728\u540E\u53F0\u8FD0\u884C` : "\u540E\u53F0\u8FD0\u884C\uFF0C\u5207\u7AE0\u6216\u56DE\u5230\u4E66\u67B6\u90FD\u4E0D\u4F1A\u4E2D\u65AD" })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "button",
            {
              ref: closeRef,
              type: "button",
              className: "p2c-icon-btn p2c-task-close",
              onClick: onClose,
              "aria-label": "\u5173\u95ED\u751F\u6210\u4EFB\u52A1",
              title: "\u5173\u95ED",
              children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CloseIcon, { size: 15 })
            }
          )
        ] }),
        error !== null && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "p2c-task-sync-error", role: "alert", children: error }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "p2c-task-scroll p2c-scroll", children: ordered.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "p2c-task-empty", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "p2c-task-empty-icon", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(TaskIcon, { size: 20 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-empty-title", children: "\u8FD8\u6CA1\u6709\u751F\u6210\u4EFB\u52A1" }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-empty-note", children: "\u5728\u4EFB\u4E00\u7AE0\u7684\u901F\u8BFB\u5361\u4E0A\u70B9\u300C\u751F\u6210\u7CBE\u8BFB\u5361\u300D\uFF0C\u4EFB\u52A1\u5C31\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC\uFF1B\u53EF\u4EE5\u968F\u65F6\u5207\u7AE0\u6216\u56DE\u4E66\u67B6\u770B\u5B83\u5B8C\u6210\u3002" })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("ul", { className: "p2c-task-list", "aria-label": "\u751F\u6210\u4EFB\u52A1\u5217\u8868", children: ordered.map((job) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("li", { className: `p2c-task-row is-${job.status}`, children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "p2c-task-row-head", children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: `p2c-task-dot is-${job.status}`, "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "p2c-task-row-main", children: [
              /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "p2c-task-row-chapter", children: chapterLabel2(job) }),
              /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "p2c-task-row-meta", children: [
                job.bookTitle,
                " \xB7 ",
                jobMeta(job),
                " \xB7 ",
                timeOf(job.startedAt)
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: `p2c-task-status is-${job.status}`, children: job.status === "running" && job.cancelling ? "\u53D6\u6D88\u4E2D" : STATUS_LABEL[job.status] })
          ] }),
          job.status === "running" && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "p2c-task-track", "aria-hidden": "true" }),
          job.error !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-row-error", children: job.error.message }),
          job.status === "success" && job.meta !== void 0 && job.meta.warnings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-row-warn", children: job.meta.warnings.join(" \xB7 ") }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "p2c-task-row-actions", children: job.status === "running" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "button",
            {
              type: "button",
              className: "p2c-text-btn",
              onClick: () => onCancel(job.id),
              disabled: job.cancelling,
              children: job.cancelling ? "\u53D6\u6D88\u4E2D\u2026" : "\u53D6\u6D88\u4EFB\u52A1"
            }
          ) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "button",
            {
              type: "button",
              className: "p2c-text-btn",
              onClick: () => onOpenJob(job),
              children: "\u6253\u5F00\u8FD9\u4E00\u7AE0"
            }
          ) })
        ] }, job.id)) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "p2c-task-foot", children: "\u4EFB\u52A1\u7531\u672C\u673A DSH \u8FDB\u7A0B\u6267\u884C\u3002\u5173\u95ED\u8FD9\u4E2A\u9875\u9762\u4E0D\u4F1A\u4E2D\u65AD\uFF1BDSH \u91CD\u542F\u4F1A\u4E22\u5931\u5C1A\u672A\u5B8C\u6210\u7684\u4EFB\u52A1\u3002" })
      ]
    }
  ) });
}

// src/client/components/Reader.tsx
var import_react10 = require("react");

// src/client/components/UnderstandingSection.tsx
var import_react7 = require("react");

// src/client/notes.ts
var NOTES_STORAGE_KEY = "pdf2card.notes.v1";
function isRecord4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function noteKey(bookId, chapterIndex, cardId) {
  return `${bookId}:${chapterIndex}:${cardId}`;
}
function readNotesState() {
  try {
    if (typeof localStorage === "undefined") return { notes: {} };
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (raw === null || raw.trim() === "") return { notes: {} };
    const value = JSON.parse(raw);
    if (!isRecord4(value) || !isRecord4(value.notes)) return { notes: {} };
    const notes = {};
    for (const [key, note] of Object.entries(value.notes)) {
      if (typeof note === "string") notes[key] = note;
    }
    return { notes };
  } catch {
    return { notes: {} };
  }
}
function readNote(key) {
  return readNotesState().notes[key] ?? "";
}
function saveNote(key, value) {
  if (typeof localStorage === "undefined") return;
  const state = readNotesState();
  if (value.trim() === "") delete state.notes[key];
  else state.notes[key] = value;
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(state));
  } catch {
  }
}

// src/client/useCardNotes.ts
var import_react6 = require("react");
var MIN_ATTEMPT_CHARS = 10;
function keyOf(chapterIndex, cardId) {
  return `${chapterIndex}:${cardId}`;
}
function attemptsOf(notes, chapterIndex, cardId) {
  return notes.cards[keyOf(chapterIndex, cardId)]?.attempts ?? [];
}
function mergeAttempt(attempts, attempt) {
  const index = attempts.findIndex((candidate) => candidate.id === attempt.id);
  if (index === -1) return [...attempts, attempt];
  return attempts.map((candidate) => candidate.id === attempt.id ? attempt : candidate);
}
function useCardNotes({
  api,
  bookId,
  chapterIndex,
  cardId,
  sessionId
}) {
  const [attempts, setAttempts] = (0, import_react6.useState)([]);
  const [loading, setLoading] = (0, import_react6.useState)(true);
  const [busy, setBusy] = (0, import_react6.useState)(false);
  const [evaluatingId, setEvaluatingId] = (0, import_react6.useState)(null);
  const [error, setError] = (0, import_react6.useState)(null);
  const mounted = (0, import_react6.useRef)(true);
  const evaluation = (0, import_react6.useRef)(null);
  (0, import_react6.useEffect)(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      evaluation.current?.abort();
    };
  }, []);
  const key = keyOf(chapterIndex, cardId);
  (0, import_react6.useEffect)(() => {
    const controller = new AbortController();
    setAttempts([]);
    setLoading(true);
    setError(null);
    void api.getNotes(bookId, controller.signal).then((notes) => {
      if (controller.signal.aborted || !mounted.current) return;
      setAttempts(attemptsOf(notes, chapterIndex, cardId));
    }).catch((failure) => {
      if (controller.signal.aborted || isAbortError(failure) || !mounted.current) return;
      setError(`\u8BFB\u53D6\u5B66\u4E60\u8BB0\u5F55\u5931\u8D25\uFF1A${errorMessage(failure)}`);
    }).finally(() => {
      if (!controller.signal.aborted && mounted.current) setLoading(false);
    });
    return () => {
      controller.abort();
    };
  }, [api, bookId, chapterIndex, cardId, key]);
  const apply2 = (0, import_react6.useCallback)((response) => {
    if (!mounted.current) return;
    setAttempts((current) => {
      const server = attemptsOf(response.notes, chapterIndex, cardId);
      return server.length > 0 ? server : mergeAttempt(current, response.attempt);
    });
  }, [chapterIndex, cardId]);
  const evaluate = (0, import_react6.useCallback)(async (attempt) => {
    evaluation.current?.abort();
    const controller = new AbortController();
    evaluation.current = controller;
    setEvaluatingId(attempt.id);
    setError(null);
    try {
      const response = await api.evaluateNote({
        bookId,
        chapterIndex,
        cardId,
        attemptId: attempt.id,
        ...sessionId === void 0 || sessionId === "" ? {} : { sessionId }
      }, controller.signal);
      apply2(response);
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (!isAbortError(failure) && mounted.current) {
        setError(`\u8FD9\u4E00\u904D\u5DF2\u4FDD\u5B58\uFF0C\u4F46 AI \u8BC4\u4F30\u5931\u8D25\uFF1A${errorMessage(failure)}`);
      }
    } finally {
      if (mounted.current) setEvaluatingId(null);
    }
  }, [api, apply2, bookId, cardId, chapterIndex, sessionId]);
  const submit = (0, import_react6.useCallback)(async (answer) => {
    const text = answer.trim();
    if (text.length < MIN_ATTEMPT_CHARS) {
      setError(`\u81F3\u5C11\u5199 ${MIN_ATTEMPT_CHARS} \u4E2A\u5B57\uFF0CAI \u624D\u80FD\u5224\u65AD\u4F60\u7684\u7406\u89E3\u3002`);
      return null;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api.appendNote({ bookId, chapterIndex, cardId, answer: text });
      apply2(response);
      await evaluate(response.attempt);
      return response.attempt;
    } catch (failure) {
      if (mounted.current) setError(`\u4FDD\u5B58\u5931\u8D25\uFF1A${errorMessage(failure)}`);
      return null;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [api, apply2, bookId, cardId, chapterIndex, evaluate]);
  const retryEvaluation = (0, import_react6.useCallback)(async (attemptId) => {
    const attempt = attempts.find((candidate) => candidate.id === attemptId);
    if (attempt === void 0 || busy || evaluatingId !== null) return;
    setBusy(true);
    try {
      await evaluate(attempt);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [attempts, busy, evaluatingId, evaluate]);
  return {
    attempts,
    loading,
    busy,
    evaluatingId,
    error,
    submit,
    retryEvaluation,
    dismissError: () => {
      setError(null);
    }
  };
}

// src/client/components/UnderstandingSection.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var VERDICT_LABEL = {
  accurate: "\u7406\u89E3\u51C6\u786E",
  partial: "\u90E8\u5206\u51C6\u786E",
  off: "\u7406\u89E3\u6709\u504F\u5DEE"
};
function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
function EvaluationView({ evaluation }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: `p2c-eval is-${evaluation.verdict}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-eval-summary", children: evaluation.summary }),
    evaluation.strengths.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "p2c-eval-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h5", { className: "p2c-eval-heading", children: "\u8BF4\u5BF9\u7684\u5730\u65B9" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "p2c-eval-list", children: evaluation.strengths.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { children: item }, index)) })
    ] }),
    evaluation.deviations.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "p2c-eval-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h5", { className: "p2c-eval-heading", children: "\u504F\u5DEE\u4E0E\u66F4\u6B63" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "p2c-eval-deviations", children: evaluation.deviations.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-eval-claim", children: item.claim }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-eval-correction", children: item.correction }),
        item.source !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("cite", { className: "p2c-eval-source", children: item.source })
      ] }, index)) })
    ] }),
    evaluation.missing.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "p2c-eval-section", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("h5", { className: "p2c-eval-heading", children: "\u6F0F\u6389\u7684\u5173\u952E\u70B9" }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "p2c-eval-list", children: evaluation.missing.map((item, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { children: item }, index)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "p2c-eval-suggestion", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: "\u4E0B\u4E00\u6B21\uFF1A" }),
      evaluation.suggestion
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("p", { className: "p2c-eval-meta", children: [
      VERDICT_LABEL[evaluation.verdict],
      " \xB7 ",
      evaluation.score,
      " \u5206 \xB7 ",
      evaluation.model,
      " \xB7 ",
      formatWhen(evaluation.evaluatedAt)
    ] })
  ] });
}
function AttemptView({
  attempt,
  round,
  evaluating,
  busy,
  onRetry
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { className: "p2c-note-attempt", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "p2c-note-attempt-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "p2c-note-round", children: [
        "\u7B2C ",
        round,
        " \u6B21"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: `p2c-verdict is-${attempt.evaluation?.verdict ?? "pending"}`, children: attempt.evaluation === void 0 ? evaluating ? "\u8BC4\u4F30\u4E2D\u2026" : "\u672A\u8BC4\u4F30" : VERDICT_LABEL[attempt.evaluation.verdict] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("time", { className: "p2c-note-time", dateTime: attempt.createdAt, children: formatWhen(attempt.createdAt) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-note-answer", children: attempt.answer }),
    attempt.evaluation !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(EvaluationView, { evaluation: attempt.evaluation }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "p2c-note-pending", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: evaluating ? "AI \u6B63\u5728\u5BF9\u7167\u539F\u6587\u8BC4\u4F30\u2026" : "\u8FD9\u4E00\u904D\u8FD8\u6CA1\u6709 AI \u8BC4\u4EF7\u3002" }),
      !evaluating && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: onRetry, disabled: busy, children: "\u8BF7 AI \u8BC4\u4F30" })
    ] })
  ] });
}
function UnderstandingSection({
  api,
  bookId,
  chapterIndex,
  cardId,
  prompt,
  sessionId
}) {
  const key = noteKey(bookId, chapterIndex, cardId);
  const [note, setNote] = (0, import_react7.useState)(() => readNote(key));
  const notes = useCardNotes({
    api,
    bookId,
    chapterIndex,
    cardId,
    ...sessionId === void 0 ? {} : { sessionId }
  });
  const nextRound = notes.attempts.length + 1;
  const canSubmit = note.trim().length >= MIN_ATTEMPT_CHARS && !notes.busy && notes.evaluatingId === null;
  const updateNote = (value) => {
    setNote(value);
    saveNote(key, value);
  };
  const submit = async () => {
    const saved = await notes.submit(note);
    if (saved !== null) updateNote("");
  };
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "p2c-understanding", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-recall-prompt", children: prompt }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("label", { className: "p2c-note-label", children: [
      "\u6211\u7684\u7406\u89E3 \xB7 \u7B2C ",
      nextRound,
      " \u904D",
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
        "textarea",
        {
          className: "p2c-note-input",
          value: note,
          onChange: (event) => {
            updateNote(event.currentTarget.value);
          },
          placeholder: "\u5148\u522B\u770B\u4E0A\u9762\u7684\u53C2\u8003\uFF0C\u7528\u81EA\u5DF1\u7684\u8BDD\u5199\u4E00\u904D\uFF1B\u63D0\u4EA4\u540E\u4F1A\u5BF9\u7167\u539F\u6587\u8BC4\u4F30\u3002",
          rows: 4,
          spellCheck: false,
          disabled: notes.busy
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "p2c-note-meta", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
        note.trim().length,
        " \u5B57",
        note.trim().length > 0 && note.trim().length < MIN_ATTEMPT_CHARS ? `\uFF08\u81F3\u5C11 ${MIN_ATTEMPT_CHARS} \u5B57\uFF09` : ""
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: "\u63D0\u4EA4\u4F1A\u628A\u8FD9\u904D\u590D\u8FF0\u548C\u672C\u7AE0\u76F8\u5173\u539F\u6587\u53D1\u7ED9\u5F53\u524D\u6A21\u578B" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "p2c-note-actions", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "button",
      {
        type: "button",
        className: "p2c-btn p2c-btn-primary p2c-note-submit",
        onClick: () => {
          void submit();
        },
        disabled: !canSubmit,
        children: notes.evaluatingId !== null ? "AI \u6B63\u5728\u8BC4\u4F30\u2026" : notes.busy ? "\u6B63\u5728\u4FDD\u5B58\u2026" : `\u63D0\u4EA4\u7B2C ${nextRound} \u904D\u5E76\u8BF7 AI \u8BC4\u4F30`
      }
    ) }),
    notes.error !== null && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "p2c-note-error", role: "alert", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: notes.error }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: notes.dismissError, children: "\u77E5\u9053\u4E86" })
    ] }),
    notes.loading ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-note-empty", children: "\u6B63\u5728\u8BFB\u53D6\u5B66\u4E60\u8BB0\u5F55\u2026" }) : notes.attempts.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "p2c-note-empty", children: "\u8FD8\u6CA1\u6709\u63D0\u4EA4\u8BB0\u5F55\u3002\u5199\u5B8C\u7B2C\u4E00\u904D\u5E76\u63D0\u4EA4\uFF0CAI \u4F1A\u5BF9\u7167\u539F\u6587\u6307\u51FA\u54EA\u91CC\u5BF9\u4E86\u3001\u54EA\u91CC\u504F\u4E86\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ol", { className: "p2c-note-history", children: [...notes.attempts].reverse().map((attempt, index) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      AttemptView,
      {
        attempt,
        round: notes.attempts.length - index,
        evaluating: notes.evaluatingId === attempt.id,
        busy: notes.busy,
        onRetry: () => {
          void notes.retryEvaluation(attempt.id);
        }
      },
      attempt.id
    )) })
  ] });
}

// src/client/components/RichCard.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var ORIGIN_BADGE = {
  auto: { label: "\u7CBE\u8BFB", className: "is-auto" },
  curated: { label: "\u624B\u5199", className: "is-curated" },
  llm: { label: "\u6A21\u578B", className: "is-llm" }
};
var LANGUAGE_LABEL = {
  c: "C",
  cpp: "C++",
  java: "Java",
  dart: "Dart",
  python: "Python",
  javascript: "JavaScript",
  typescript: "TypeScript",
  tcl: "Tcl",
  shell: "Shell",
  sql: "SQL",
  text: "\u6587\u672C",
  mixed: "\u6DF7\u5408",
  other: "\u5176\u4ED6"
};
function languageLabel(figure) {
  if (figure.language === "mixed" && figure.languages !== void 0 && figure.languages.length > 0) {
    return figure.languages.map((language) => LANGUAGE_LABEL[language] ?? language).join(" / ");
  }
  return LANGUAGE_LABEL[figure.language] ?? figure.language;
}
function CodeFigure({ figure, kind }) {
  const lines = figure.code.split("\n");
  const provenance = figure.provenanceLabel;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("figure", { className: `p2c-code p2c-code-${kind}`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("figcaption", { className: "p2c-code-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { className: "p2c-code-caption", children: figure.caption }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-code-source", children: figure.sourceNote })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "p2c-code-badges", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-code-badge", children: languageLabel(figure) }),
      provenance !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: `p2c-prov-badge is-${figure.provenance}`, children: provenance }),
      kind === "new" && figure.focus !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-code-badge p2c-code-focus", children: figure.focus })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("pre", { className: "p2c-code-pre", tabIndex: 0, "aria-label": `${figure.caption} \u4EE3\u7801`, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("code", { children: lines.map((line, index) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "p2c-code-line", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-code-ln", "aria-hidden": "true", children: index + 1 }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-code-text", children: line === "" ? "\xA0" : line })
    ] }, index)) }) })
  ] });
}
function splitBackToBook(rich) {
  const label = rich.backToBook.sectionsLabel?.trim();
  const text = rich.backToBook.text.trim();
  if (label !== void 0 && label !== "" && text.startsWith(label)) {
    return { label, text: text.slice(label.length).replace(/^[\s·,，]+/, "") };
  }
  return { label: label === "" ? void 0 : label, text };
}
function RichCardBody({
  card,
  chapter,
  chapterPosition,
  cardIndex,
  total,
  bookId,
  api,
  sessionId,
  onShowOriginal
}) {
  const rich = card.rich;
  const origin = ORIGIN_BADGE[card.origin] ?? ORIGIN_BADGE.auto;
  const official = rich.officialCode;
  const newExample = rich.newExample;
  const jumpPage = official?.pages[0] ?? rich.backToBook.pages[0] ?? card.page;
  const backToBook = splitBackToBook(rich);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
    "article",
    {
      className: "p2c-paper-card p2c-rich-card",
      tabIndex: 0,
      role: "group",
      "aria-roledescription": "\u5B66\u4E60\u5361\u7247",
      "aria-label": `\u7B2C ${cardIndex + 1} \u5F20\uFF0C\u5171 ${total} \u5F20\uFF1A${rich.question}`,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "p2c-rich-eyebrow", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "p2c-rich-eyebrow-text", children: [
            "\u7B2C ",
            chapter.index,
            " \u7AE0 / \u5361\u7247 ",
            rich.num,
            " \xB7 ",
            rich.tag
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: `p2c-origin-badge ${origin.className}`, children: origin.label }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-nav-chip", children: rich.nav })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h3", { className: "p2c-rich-question", children: rich.question }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-rich-lead", children: rich.cardFace }),
        official !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CodeFigure, { figure: official, kind: "official" }),
          official.note !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-code-note", children: official.note })
        ] }),
        newExample !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(CodeFigure, { figure: newExample, kind: "new" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-code-note", children: newExample.prose })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("details", { className: "p2c-rich-details", open: true, children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("summary", { children: "\u4F5C\u8005\u7684\u8BBA\u8BC1\u4E0E\u4E66\u4E2D\u4F8B\u5B50" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h4", { className: "p2c-detail-heading", children: "\u4F5C\u8005\u7684\u8BBA\u8BC1" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-detail-body", children: rich.expansion }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h4", { className: "p2c-detail-heading", children: "\u4E66\u4E2D\u4F8B\u5B50" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-detail-body", children: rich.bookExample }),
          newExample?.prose !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h4", { className: "p2c-detail-heading", children: "\u65B0\u4F8B\u5B50" }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "p2c-detail-body", children: newExample.prose })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("details", { className: "p2c-rich-details p2c-recall", open: true, children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("summary", { children: "\u7528\u81EA\u5DF1\u7684\u8BDD\u8BF4\u4E00\u904D" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            UnderstandingSection,
            {
              api,
              bookId,
              chapterIndex: chapterPosition,
              cardId: card.id,
              prompt: rich.recall,
              ...sessionId === void 0 ? {} : { sessionId }
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("footer", { className: "p2c-rich-footer", children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "p2c-backbook", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-backbook-label", children: "\u56DE\u539F\u4E66" }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "p2c-backbook-text", children: [
              backToBook.label !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
                /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "p2c-backbook-section", children: backToBook.label }),
                " "
              ] }),
              backToBook.text
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "p2c-rich-footer-row", children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: "p2c-card-counter", "aria-hidden": "true", children: [
              cardIndex + 1,
              " / ",
              total
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "p2c-page-pills", "aria-label": "\u56DE\u539F\u4E66\u9875\u7801", children: rich.backToBook.pages.map((page) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
              "button",
              {
                type: "button",
                className: "p2c-page-pill p2c-page-pill-btn",
                onClick: () => onShowOriginal(page),
                "aria-label": `\u67E5\u770B\u539F\u6587\u7B2C ${page} \u9875`,
                children: [
                  "p.",
                  page
                ]
              },
              page
            )) }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(
              "button",
              {
                type: "button",
                className: "p2c-text-btn p2c-rich-jump",
                onClick: () => onShowOriginal(jumpPage),
                "aria-label": `\u67E5\u770B\u539F\u6587\u7B2C ${jumpPage} \u9875`,
                children: [
                  "\u67E5\u770B\u539F\u6587 \xB7 p.",
                  jumpPage,
                  /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ArrowRightIcon, { size: 12 })
                ]
              }
            )
          ] })
        ] })
      ]
    }
  );
}
function RichCardView(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(RichCardBody, { ...props }, `${props.chapterPosition}:${props.card.id}`);
}

// src/client/components/CardsPane.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
function kindLabel(card) {
  switch (card.kind) {
    case "qa":
      return "\u95EE\u7B54";
    case "cloze":
      return "\u586B\u7A7A";
    default:
      return "\u8981\u70B9";
  }
}
function labelKey(value) {
  return value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
}
function sectionBadge(card) {
  const section = card.section ?? kindLabel(card);
  const number = /^(\d+(?:\.\d+)*)\s+/.exec(section)?.[1];
  if (number !== void 0 && labelKey(section).endsWith(labelKey(card.front))) return `\xA7${number}`;
  return section;
}
function cardPages(card) {
  return Array.from(new Set(card.pages.length > 0 ? card.pages : [card.page]));
}
function CardsPane({
  chapter,
  chapterPosition,
  bookId,
  api,
  sessionId,
  cardIndex,
  onShowOriginal,
  generation
}) {
  const cards = chapter.cards;
  const generationPanel = generation === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(GenerationPanel, { chapter, ...generation });
  if (cards.length === 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "p2c-cards", children: [
      generationPanel,
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "p2c-blank", children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "p2c-blank-icon", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(CardIcon, { size: 18 }) }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: "p2c-blank-title", children: "\u672C\u7AE0\u6682\u65E0\u5361\u7247" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { className: "p2c-blank-note", children: "\u81EA\u52A8\u751F\u6210\u5361\u7247\u7684\u9636\u6BB5\u6CA1\u6709\u4E3A\u672C\u7BC7\u5185\u5BB9\u7559\u4E0B\u5361\u7247\uFF0C\u53EF\u4EE5\u76F4\u63A5\u9605\u8BFB\u539F\u6587\uFF0C\u6216\u7528\u5F53\u524D\u6A21\u578B\u751F\u6210\u95EE\u7B54\u7CBE\u8BFB\u5361\u3002" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: () => onShowOriginal(chapter.startPage), children: "\u9605\u8BFB\u539F\u6587" })
      ] })
    ] });
  }
  const card = cards[cardIndex] ?? cards[0];
  if (card === void 0) return null;
  const activeIndex = cards[cardIndex] === void 0 ? 0 : cardIndex;
  const pages = cardPages(card);
  const section = sectionBadge(card);
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "p2c-cards", children: [
    generationPanel,
    card.rich !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      RichCardView,
      {
        card,
        chapter,
        chapterPosition,
        cardIndex: activeIndex,
        total: cards.length,
        bookId,
        api,
        ...sessionId === void 0 ? {} : { sessionId },
        onShowOriginal
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
      "article",
      {
        className: "p2c-paper-card",
        tabIndex: 0,
        role: "group",
        "aria-roledescription": "\u5B66\u4E60\u5361\u7247",
        "aria-label": `\u7B2C ${activeIndex + 1} \u5F20\uFF0C\u5171 ${cards.length} \u5F20\uFF1A${card.front}`,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "p2c-card-topline", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "p2c-section-label", children: section }) }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: "p2c-card-front", children: card.front }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "p2c-card-back", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "p2c-card-back-label", children: "\u8981\u70B9" }),
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { children: card.back })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("blockquote", { className: "p2c-excerpt", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("p", { children: card.excerpt }),
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "p2c-page-pills", "aria-label": "\u539F\u6587\u9875\u7801", children: pages.map((page) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
              "button",
              {
                type: "button",
                className: "p2c-page-pill p2c-page-pill-btn",
                onClick: () => onShowOriginal(page),
                "aria-label": `\u8DF3\u5230\u539F\u6587\u7B2C ${page} \u9875`,
                children: [
                  "p.",
                  page
                ]
              },
              page
            )) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("section", { className: "p2c-understanding p2c-understanding-inline", "aria-label": "\u7528\u81EA\u5DF1\u7684\u8BDD\u8BF4\u4E00\u904D", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h4", { className: "p2c-understanding-title", children: "\u7528\u81EA\u5DF1\u7684\u8BDD\u8BF4\u4E00\u904D" }),
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
              UnderstandingSection,
              {
                api,
                bookId,
                chapterIndex: chapterPosition,
                cardId: card.id,
                prompt: `\u8FD9\u5F20\u5361\u8BF4\uFF1A${card.front} \u7528\u4F60\u81EA\u5DF1\u7684\u8BDD\u8BB2\u4E00\u904D\u5B83\u7684\u6838\u5FC3\u7ED3\u8BBA\uFF0C\u4EE5\u53CA\u4E3A\u4EC0\u4E48\u6210\u7ACB\u3002`,
                ...sessionId === void 0 ? {} : { sessionId }
              },
              `${chapterPosition}:${card.id}`
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "p2c-card-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: "p2c-card-counter", "aria-hidden": "true", children: [
              activeIndex + 1,
              " / ",
              cards.length
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
              "button",
              {
                type: "button",
                className: "p2c-text-btn",
                onClick: () => onShowOriginal(card.page),
                "aria-label": `\u67E5\u770B\u539F\u6587\u7B2C ${card.page} \u9875`,
                children: [
                  "\u67E5\u770B\u539F\u6587 \xB7 p.",
                  card.page,
                  /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ArrowRightIcon, { size: 12 })
                ]
              }
            )
          ] })
        ]
      }
    )
  ] });
}

// src/client/components/OriginalPane.tsx
var import_react8 = require("react");
var import_jsx_runtime8 = require("react/jsx-runtime");
function groupByPage(blocks) {
  const groups = [];
  for (const block of blocks) {
    const last = groups[groups.length - 1];
    if (last !== void 0 && last.page === block.page) last.blocks.push(block);
    else groups.push({ page: block.page, blocks: [block] });
  }
  return groups;
}
function findPageTarget(container, page) {
  const exact = container.querySelector(`[data-page="${page}"]`);
  if (exact !== null) return exact;
  let fallback = null;
  for (const group of container.querySelectorAll("[data-page]")) {
    const candidate = Number(group.dataset.page);
    if (!Number.isFinite(candidate)) continue;
    fallback = group;
    if (candidate >= page) return group;
  }
  return fallback;
}
function renderBlock(block, key) {
  if (block.kind === "heading") {
    return block.level === 1 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h3", { children: block.text }, key) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h4", { children: block.text }, key);
  }
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { children: block.text }, key);
}
function OriginalPane({
  chapter,
  language = "other",
  scrollPage,
  scrollRef,
  onScrolled,
  onBackToCards
}) {
  const lang = language === "zh" ? "zh-Hans" : language === "en" ? "en" : void 0;
  const blocks = (0, import_react8.useMemo)(() => {
    const first = chapter.blocks[0];
    if (first !== void 0 && first.kind === "heading" && first.level === 1 && sameTitle(first.text, chapter.title)) {
      return chapter.blocks.slice(1);
    }
    return chapter.blocks;
  }, [chapter]);
  const groups = (0, import_react8.useMemo)(() => groupByPage(blocks), [blocks]);
  (0, import_react8.useEffect)(() => {
    if (scrollPage === null) return;
    const container = scrollRef.current;
    if (container === null) {
      onScrolled();
      return;
    }
    const target = findPageTarget(container, scrollPage);
    if (target !== null) {
      const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      container.scrollTo({ top: Math.max(0, top - 6), behavior: "smooth" });
    }
    onScrolled();
  }, [scrollPage, scrollRef, onScrolled]);
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("article", { className: "p2c-original", lang, "aria-label": `${chapter.title} \u539F\u6587`, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "p2c-article-top", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "p2c-article-eyebrow", children: [
        "\u7B2C ",
        chapter.index,
        " \u7AE0"
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("button", { type: "button", className: "p2c-link-btn", onClick: onBackToCards, children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(BackIcon, { size: 12 }),
        "\u56DE\u5230\u5361\u7247"
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("header", { className: "p2c-article-head", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h2", { className: "p2c-article-title", children: chapter.title }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "p2c-article-meta", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { children: [
          "p.",
          chapter.startPage,
          "\u2013",
          chapter.endPage
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { children: [
          formatCount(chapter.wordCount),
          " \u8BCD"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { children: [
          chapter.cards.length,
          " \u5F20\u5361\u7247"
        ] })
      ] })
    ] }),
    groups.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "p2c-blank", style: { marginTop: "18px" }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "p2c-blank-icon", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(TextIcon, { size: 18 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h3", { className: "p2c-blank-title", children: "\u672C\u7AE0\u6682\u65E0\u539F\u6587" }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "p2c-blank-note", children: "\u89E3\u6790\u5668\u6CA1\u6709\u4E3A\u672C\u7AE0\u4FDD\u7559\u53EF\u8BFB\u6587\u672C\uFF0C\u53EF\u4EE5\u5148\u67E5\u770B\u5361\u7247\u6216\u91CD\u65B0\u5BFC\u5165 PDF\u3002" }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("button", { type: "button", className: "p2c-link-btn", onClick: onBackToCards, children: "\u56DE\u5230\u5361\u7247" })
    ] }) : groups.map((group) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("section", { className: "p2c-page-group", "data-page": group.page, "aria-label": `\u7B2C ${group.page} \u9875`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "p2c-page-marker", children: [
        "p.",
        group.page
      ] }),
      group.blocks.map((block, index) => renderBlock(block, `${group.page}-${index}`))
    ] }, group.page)),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "p2c-original-end", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("button", { type: "button", className: "p2c-link-btn", onClick: onBackToCards, children: [
      "\u56DE\u5230\u5361\u7247",
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(ArrowRightIcon, { size: 12 })
    ] }) })
  ] });
}

// src/client/components/SelectionPopup.tsx
var import_react9 = require("react");
var import_jsx_runtime9 = require("react/jsx-runtime");
var READING_TEXT = ".p2c-paper-card, .p2c-original";
var CONTROL = "button, input, textarea, select, [contenteditable]";
function readingSurface(node) {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(CONTROL) ? null : element?.closest(READING_TEXT) ?? null;
}
function SelectionPopup({ readerRef, scrollRef, api, sessionId, title, detail, onAskSelection }) {
  const popupRef = (0, import_react9.useRef)(null);
  const request = (0, import_react9.useRef)(null);
  const selected = (0, import_react9.useRef)(null);
  const [excerpt, setExcerpt] = (0, import_react9.useState)(null);
  const [result, setResult] = (0, import_react9.useState)(null);
  const changeSelection = (next) => {
    if (selected.current === next) return;
    selected.current = next;
    request.current?.abort();
    request.current = null;
    setExcerpt(next);
    setResult(null);
  };
  (0, import_react9.useEffect)(() => {
    const scroll = scrollRef.current;
    if (scroll === null) return;
    const doc = scroll.ownerDocument;
    let frame = 0;
    let dragging = false;
    const readSelection = () => {
      const selection2 = doc.getSelection();
      if (selection2?.anchorNode && popupRef.current?.contains(selection2.anchorNode)) return;
      if (!selection2 || selection2.isCollapsed || selection2.rangeCount === 0) {
        if (!popupRef.current?.contains(doc.activeElement)) changeSelection(null);
        return;
      }
      const range = selection2.getRangeAt(0);
      const surface = readingSurface(range.startContainer);
      if (surface === null || !scroll.contains(surface) || readingSurface(range.endContainer) !== surface) {
        changeSelection(null);
        return;
      }
      const text = selection2.toString().trim();
      if (text === "") {
        changeSelection(null);
        return;
      }
      const previous = selected.current;
      if (previous?.text === text && previous.range.compareBoundaryPoints(Range.START_TO_START, range) === 0 && previous.range.compareBoundaryPoints(Range.END_TO_END, range) === 0) return;
      changeSelection({ text, range: range.cloneRange() });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      if (!dragging) frame = requestAnimationFrame(readSelection);
    };
    const pointerDown = (event) => {
      if (!(event.target instanceof Node) || popupRef.current?.contains(event.target)) return;
      dragging = event.pointerType === "mouse" && event.button === 0 && scroll.contains(event.target);
      if (!event.shiftKey) changeSelection(null);
    };
    const pointerEnd = () => {
      if (!dragging) return;
      dragging = false;
      schedule();
    };
    const keyDown = (event) => {
      if (selected.current === null) return;
      if (event.key === "Tab" && !event.shiftKey && scroll.contains(doc.activeElement) && popupRef.current?.style.visibility === "visible") {
        event.preventDefault();
        popupRef.current.querySelector("button")?.focus({ preventScroll: true });
        return;
      }
      if (event.key !== "Escape") return;
      cancelAnimationFrame(frame);
      if (popupRef.current?.contains(doc.activeElement)) scroll.focus({ preventScroll: true });
      changeSelection(null);
    };
    doc.addEventListener("selectionchange", schedule);
    doc.addEventListener("pointerdown", pointerDown, true);
    doc.addEventListener("pointerup", pointerEnd, true);
    doc.addEventListener("pointercancel", pointerEnd, true);
    doc.addEventListener("keydown", keyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      request.current?.abort();
      doc.removeEventListener("selectionchange", schedule);
      doc.removeEventListener("pointerdown", pointerDown, true);
      doc.removeEventListener("pointerup", pointerEnd, true);
      doc.removeEventListener("pointercancel", pointerEnd, true);
      doc.removeEventListener("keydown", keyDown, true);
    };
  }, [scrollRef]);
  (0, import_react9.useLayoutEffect)(() => {
    const reader = readerRef.current;
    const scroll = scrollRef.current;
    const popup = popupRef.current;
    if (reader === null || scroll === null || popup === null || excerpt === null) return;
    const chapterbar = scroll.querySelector(".p2c-chapterbar");
    const position = () => {
      const viewport = scroll.getBoundingClientRect();
      const bottom = Math.min(viewport.bottom, chapterbar?.getBoundingClientRect().top ?? viewport.bottom);
      const origin = reader.getBoundingClientRect();
      const rect = Array.from(excerpt.range.getClientRects()).reverse().find((rect2) => rect2.width > 0 && rect2.bottom > viewport.top && rect2.top < bottom && rect2.right > viewport.left && rect2.left < viewport.right);
      popup.style.visibility = rect === void 0 ? "hidden" : "visible";
      if (rect === void 0) return;
      const gap = 6;
      popup.style.maxHeight = `${Math.min(280, Math.max(0, bottom - viewport.top - 2 * gap))}px`;
      const x = (rect.left + rect.right - popup.offsetWidth) / 2;
      const below = rect.bottom + gap;
      const above = rect.top - gap - popup.offsetHeight;
      const y = below + popup.offsetHeight <= bottom - gap ? below : above;
      popup.style.left = `${Math.max(viewport.left + gap, Math.min(x, viewport.right - popup.offsetWidth - gap)) - origin.left}px`;
      popup.style.top = `${Math.max(viewport.top + gap, Math.min(y, bottom - popup.offsetHeight - gap)) - origin.top}px`;
    };
    position();
    scroll.addEventListener("scroll", position, { passive: true });
    const resize = new ResizeObserver(position);
    resize.observe(reader);
    resize.observe(scroll);
    resize.observe(popup);
    return () => {
      scroll.removeEventListener("scroll", position);
      resize.disconnect();
    };
  }, [excerpt, readerRef, scrollRef]);
  if (excerpt === null) return null;
  const busy = result?.kind === "translating" || result?.kind === "opening";
  const statusText = result?.kind === "translating" ? selection.translating : result?.kind === "opening" ? selection.opening : result?.kind === "translation" ? result.text : void 0;
  const run = async (action) => {
    if (request.current !== null) return;
    const controller = new AbortController();
    request.current = controller;
    setResult({ kind: action === "translate" ? "translating" : "opening" });
    try {
      if (action === "translate") {
        const translation = await api.translateSelection(excerpt.text, sessionId, controller.signal);
        if (!controller.signal.aborted) setResult({ kind: "translation", text: translation });
      } else if (onAskSelection !== void 0) {
        await onAskSelection({ text: excerpt.text, title, detail });
        if (!controller.signal.aborted) changeSelection(null);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        const label = action === "translate" ? selection.translationFailed : selection.openFailed;
        setResult({ kind: "error", text: `${label}\uFF1A${errorMessage(error)}` });
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "p2c-selection-popup", ref: popupRef, role: "group", "aria-label": selection.actions, children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "p2c-selection-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          type: "button",
          className: "p2c-btn",
          "aria-disabled": busy || result?.kind === "translation",
          onMouseDown: (event) => event.preventDefault(),
          onClick: () => {
            if (result?.kind !== "translation") void run("translate");
          },
          children: selection.translate
        }
      ),
      onAskSelection !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          type: "button",
          className: "p2c-btn",
          "aria-disabled": busy,
          title: selection.askHint,
          onMouseDown: (event) => event.preventDefault(),
          onClick: () => {
            void run("ask");
          },
          children: selection.ask
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "p2c-selection-result", role: "status", children: statusText }),
    result?.kind === "error" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "p2c-selection-result", role: "alert", children: result.text })
  ] });
}

// src/client/components/Reader.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
function initialPosition(book) {
  const saved = readBookProgress(book.id);
  const chapterIndex = saved === void 0 ? 0 : clamp(saved.chapterIndex, 0, Math.max(0, book.chapters.length - 1));
  const chapter = book.chapters[chapterIndex];
  const cardIndex = saved === void 0 ? 0 : clamp(saved.cardIndex, 0, Math.max(0, (chapter?.cards.length ?? 1) - 1));
  return {
    chapterIndex,
    cardIndex,
    mode: saved?.mode === "original" ? "original" : "cards"
  };
}
function hasOwnArrowKeys(target) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"], .p2c-code-pre, .p2c-selection-popup') !== null;
}
function Reader({
  book,
  api,
  sessionId,
  onAskSelection,
  onBack,
  generation,
  onOpenTasks,
  jumpRequest = null,
  onCardViewed
}) {
  const [initial] = (0, import_react10.useState)(() => initialPosition(book));
  const [chapterIndex, setChapterIndex] = (0, import_react10.useState)(initial.chapterIndex);
  const [cardIndex, setCardIndex] = (0, import_react10.useState)(initial.cardIndex);
  const [mode, setMode] = (0, import_react10.useState)(initial.mode);
  const [scrollPage, setScrollPage] = (0, import_react10.useState)(null);
  const [confirming, setConfirming] = (0, import_react10.useState)(false);
  const [pending, setPending] = (0, import_react10.useState)(false);
  const [localError, setLocalError] = (0, import_react10.useState)(null);
  const readerRef = (0, import_react10.useRef)(null);
  const scrollRef = (0, import_react10.useRef)(null);
  const chapters = book.chapters;
  const currentChapter = chapters[chapterIndex] ?? chapters[0];
  const cardCount = currentChapter?.cards.length ?? 0;
  const activeCardIndex = cardIndex < cardCount ? cardIndex : 0;
  const currentCard = currentChapter?.cards[activeCardIndex];
  const navigateCards = mode === "cards" && cardCount > 0;
  const runningCount = generation.jobs.filter((job) => job.status === "running").length;
  const currentJob = (0, import_react10.useMemo)(() => generation.jobs.find((job) => job.bookId === book.id && job.chapterIndex === chapterIndex), [generation.jobs, book.id, chapterIndex]);
  const visibleJob = currentJob !== void 0 && !generation.dismissed.has(currentJob.id) ? currentJob : null;
  (0, import_react10.useEffect)(() => {
    if (currentChapter === void 0) return;
    saveReadingProgress(book.id, { chapterIndex, cardIndex, mode });
  }, [book.id, chapterIndex, cardIndex, mode, currentChapter]);
  (0, import_react10.useEffect)(() => {
    setConfirming(false);
    setPending(false);
    setLocalError(null);
  }, [chapterIndex]);
  (0, import_react10.useEffect)(() => {
    if (jumpRequest === null) return;
    setChapterIndex(clamp(jumpRequest.chapterIndex, 0, Math.max(0, chapters.length - 1)));
    setCardIndex(0);
    setMode("cards");
    setScrollPage(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [jumpRequest, chapters.length]);
  (0, import_react10.useEffect)(() => {
    const count = currentChapter?.cards.length ?? 0;
    if (count > 0 && cardIndex > count - 1) setCardIndex(count - 1);
  }, [currentChapter, cardIndex]);
  const cardViewedRef = (0, import_react10.useRef)(onCardViewed);
  cardViewedRef.current = onCardViewed;
  const activeCardId = currentCard?.id ?? null;
  (0, import_react10.useEffect)(() => {
    if (mode !== "cards" || activeCardId === null) return;
    cardViewedRef.current?.(chapterIndex, activeCardId);
  }, [mode, chapterIndex, activeCardId]);
  const goToChapter = (0, import_react10.useCallback)((next) => {
    if (chapters.length === 0) return;
    setChapterIndex(clamp(next, 0, chapters.length - 1));
    setCardIndex(0);
    setScrollPage(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, [chapters.length]);
  const goToCard = (next) => {
    if (next < 0 || next >= cardCount || next === activeCardIndex) return;
    setCardIndex(next);
    scrollRef.current?.scrollTo({ top: 0 });
  };
  const showOriginal = (0, import_react10.useCallback)((page) => {
    setMode("original");
    setScrollPage(page);
  }, []);
  const showCards = (0, import_react10.useCallback)(() => {
    setMode("cards");
    setScrollPage(null);
    scrollRef.current?.scrollTo({ top: 0 });
  }, []);
  const switchMode = (0, import_react10.useCallback)((next) => {
    if (next === mode) return;
    if (next === "original") showOriginal(currentCard?.page ?? null);
    else showCards();
  }, [mode, currentCard, showOriginal, showCards]);
  const onScrolled = (0, import_react10.useCallback)(() => {
    setScrollPage(null);
  }, []);
  const beginGeneration = (0, import_react10.useCallback)(() => {
    setLocalError(null);
    setConfirming(true);
  }, []);
  const startGeneration2 = (0, import_react10.useCallback)(async () => {
    const targetChapter = chapterIndex;
    setConfirming(false);
    setPending(true);
    setLocalError(null);
    try {
      await generation.start(targetChapter);
    } catch (error) {
      setLocalError({ chapterIndex: targetChapter, message: errorMessage(error) });
    } finally {
      setPending(false);
    }
  }, [chapterIndex, generation.start]);
  const cancelGeneration2 = (0, import_react10.useCallback)(async () => {
    if (visibleJob === null) return;
    try {
      await generation.cancel(visibleJob.id);
    } catch (error) {
      setLocalError({ chapterIndex, message: errorMessage(error) });
    }
  }, [chapterIndex, generation.cancel, visibleJob]);
  const dismissGeneration = (0, import_react10.useCallback)(() => {
    if (visibleJob !== null) generation.dismiss(visibleJob.id);
    setLocalError(null);
  }, [generation.dismiss, visibleJob]);
  const retryGeneration = (0, import_react10.useCallback)(() => {
    setLocalError(null);
    void startGeneration2();
  }, [startGeneration2]);
  const localMessage = localError !== null && localError.chapterIndex === chapterIndex ? localError.message : null;
  const view = {
    job: visibleJob,
    confirming,
    pending,
    error: localMessage
  };
  const generationControls = {
    view,
    onStart: beginGeneration,
    onConfirm: () => {
      void startGeneration2();
    },
    onCancelConfirm: () => {
      setConfirming(false);
    },
    onCancelRun: () => {
      void cancelGeneration2();
    },
    onRetry: retryGeneration,
    onRegenerate: beginGeneration,
    onDismiss: dismissGeneration,
    onOpenTasks
  };
  const onKeyDown = (event) => {
    if (!navigateCards) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (hasOwnArrowKeys(event.target)) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = activeCardIndex + (event.key === "ArrowLeft" ? -1 : 1);
    if (next < 0 || next >= cardCount) return;
    if (event.target instanceof Element && event.target.closest(".p2c-paper-card") !== null) {
      scrollRef.current?.focus({ preventScroll: true });
    }
    goToCard(next);
  };
  const lowConfidence = book.detection.confidence === "low";
  const warnings = book.detection.warnings ?? [];
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "div",
    {
      className: "p2c-reader",
      ref: readerRef,
      role: "region",
      "aria-label": `\u300A${book.title}\u300B\u9605\u8BFB\u5668`,
      onKeyDown,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("header", { className: "p2c-reader-toolbar", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "p2c-icon-btn", onClick: onBack, "aria-label": "\u8FD4\u56DE\u4E66\u67B6", title: "\u8FD4\u56DE\u4E66\u67B6", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(BackIcon, { size: 16 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-reader-heading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-reader-title", title: book.title, children: book.title }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "p2c-reader-subtitle", children: [
              book.chapterCount,
              " \u7AE0 \xB7 ",
              book.cardCount,
              " \u5F20\u5361"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
            "button",
            {
              type: "button",
              className: `p2c-task-trigger${runningCount > 0 ? " is-running" : ""}`,
              onClick: onOpenTasks,
              "aria-label": runningCount > 0 ? `\u751F\u6210\u4EFB\u52A1\uFF0C${runningCount} \u4E2A\u8FDB\u884C\u4E2D` : "\u751F\u6210\u4EFB\u52A1",
              title: "\u751F\u6210\u4EFB\u52A1",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TaskIcon, { size: 15 }),
                runningCount > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-task-badge", children: runningCount })
              ]
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-segment", role: "group", "aria-label": "\u9605\u8BFB\u6A21\u5F0F", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
              "button",
              {
                type: "button",
                "aria-pressed": mode === "cards",
                onClick: () => switchMode("cards"),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(CardIcon, { size: 12 }),
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "\u5361\u7247" })
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
              "button",
              {
                type: "button",
                "aria-pressed": mode === "original",
                onClick: () => switchMode("original"),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(TextIcon, { size: 12 }),
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "\u539F\u6587" })
                ]
              }
            )
          ] })
        ] }),
        currentChapter === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-error-panel", role: "status", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-error-icon", children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(AlertIcon, { size: 18 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h3", { className: "p2c-error-title", children: "\u8FD9\u672C\u4E66\u8FD8\u6CA1\u6709\u53EF\u9605\u8BFB\u7684\u7AE0\u8282" }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "p2c-error-detail", children: "\u89E3\u6790\u7ED3\u679C\u4E3A\u7A7A\uFF0C\u53EF\u4EE5\u5148\u8FD4\u56DE\u4E66\u67B6\uFF0C\u5220\u9664\u540E\u91CD\u65B0\u5BFC\u5165\u3002" }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: "p2c-btn p2c-btn-primary", onClick: onBack, children: "\u8FD4\u56DE\u4E66\u67B6" })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(import_jsx_runtime10.Fragment, { children: [
          runningCount > 0 && visibleJob?.status !== "running" && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("button", { type: "button", className: "p2c-reader-taskline", onClick: onOpenTasks, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-spinner", "aria-hidden": "true" }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "p2c-reader-taskline-text", children: [
              "\u540E\u53F0\u8FD8\u6709 ",
              runningCount,
              " \u4E2A\u751F\u6210\u4EFB\u52A1\u5728\u8FD0\u884C"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-reader-taskline-link", children: "\u67E5\u770B" })
          ] }),
          lowConfidence && /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-reader-note", role: "note", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(AlertIcon, { size: 13 }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "p2c-reader-note-text", children: [
              mode === "cards" ? "\u81EA\u52A8\u62C6\u7AE0\u7F6E\u4FE1\u5EA6\u8F83\u4F4E\uFF0C\u53EF\u5148\u8BFB\u539F\u6587\u3002" : "\u81EA\u52A8\u62C6\u7AE0\u7F6E\u4FE1\u5EA6\u8F83\u4F4E\uFF0C\u7AE0\u8282\u8FB9\u754C\u53EF\u80FD\u4E0D\u51C6\u786E\uFF0C\u53EF\u5BF9\u7167\u9875\u7801\u68C0\u67E5\u3002",
              warnings.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-reader-note-warnings", children: warnings.join(" \xB7 ") })
            ] }),
            mode === "cards" && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: "p2c-text-btn",
                onClick: () => {
                  showOriginal(null);
                  scrollRef.current?.scrollTo({ top: 0 });
                },
                children: "\u8BFB\u539F\u6587"
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-reader-announcement", role: "status", children: navigateCards ? `\u7B2C ${activeCardIndex + 1} \u5F20\uFF0C\u5171 ${cardCount} \u5F20` : "" }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            "div",
            {
              className: `p2c-reader-scroll p2c-scroll${mode === "original" ? " is-original" : ""}`,
              ref: scrollRef,
              tabIndex: mode === "original" ? 0 : -1,
              children: /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-reader-flow", children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("div", { className: "p2c-reader-content", children: mode === "cards" ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                  CardsPane,
                  {
                    chapter: currentChapter,
                    chapterPosition: chapterIndex,
                    bookId: book.id,
                    api,
                    ...sessionId === void 0 ? {} : { sessionId },
                    cardIndex: activeCardIndex,
                    onShowOriginal: showOriginal,
                    generation: generationControls
                  }
                ) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                  OriginalPane,
                  {
                    chapter: currentChapter,
                    language: book.language,
                    scrollPage,
                    scrollRef,
                    onScrolled,
                    onBackToCards: showCards
                  }
                ) }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("nav", { className: "p2c-chapterbar", "aria-label": "\u9605\u8BFB\u5BFC\u822A", children: [
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
                    "button",
                    {
                      type: "button",
                      className: navigateCards ? "p2c-icon-btn p2c-card-step" : "p2c-icon-btn",
                      onClick: () => navigateCards ? goToCard(activeCardIndex - 1) : goToChapter(chapterIndex - 1),
                      disabled: navigateCards ? activeCardIndex === 0 : chapterIndex <= 0,
                      "aria-label": navigateCards ? "\u4E0A\u4E00\u5F20\u5361\u7247" : "\u4E0A\u4E00\u7AE0",
                      title: navigateCards ? "\u4E0A\u4E00\u5F20\u5361\u7247" : "\u4E0A\u4E00\u7AE0",
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ChevronLeftIcon, { size: 15 }),
                        navigateCards && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "\u4E0A\u4E00\u5F20" })
                      ]
                    }
                  ),
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-select-wrap", title: currentChapter.title, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "p2c-chapter-caption", "aria-hidden": "true", children: [
                      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "p2c-chapter-name", children: currentChapter.title }),
                      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("span", { className: "p2c-chapter-position", children: [
                        "\u7B2C ",
                        currentChapter.index,
                        "/",
                        chapters.length,
                        " \u7AE0"
                      ] })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
                      "select",
                      {
                        className: "p2c-chapter-select",
                        value: chapterIndex,
                        onChange: (event) => goToChapter(Number(event.currentTarget.value)),
                        "aria-label": "\u9009\u62E9\u7AE0\u8282",
                        children: chapters.map((chapter, index) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("option", { value: index, children: chapterLabel(chapter, chapters.length) }, `${chapter.index}-${chapter.title}`))
                      }
                    ),
                    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ChevronDownIcon, { size: 13 })
                  ] }),
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
                    "button",
                    {
                      type: "button",
                      className: navigateCards ? "p2c-icon-btn p2c-card-step" : "p2c-icon-btn",
                      onClick: () => navigateCards ? goToCard(activeCardIndex + 1) : goToChapter(chapterIndex + 1),
                      disabled: navigateCards ? activeCardIndex >= cardCount - 1 : chapterIndex >= chapters.length - 1,
                      "aria-label": navigateCards ? "\u4E0B\u4E00\u5F20\u5361\u7247" : "\u4E0B\u4E00\u7AE0",
                      title: navigateCards ? "\u4E0B\u4E00\u5F20\u5361\u7247" : "\u4E0B\u4E00\u7AE0",
                      children: [
                        navigateCards && /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { children: "\u4E0B\u4E00\u5F20" }),
                        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(ChevronRightIcon, { size: 15 })
                      ]
                    }
                  )
                ] })
              ] })
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
            SelectionPopup,
            {
              readerRef,
              scrollRef,
              api,
              sessionId,
              title: book.title,
              detail: `${currentChapter.title} \xB7 ${mode === "cards" ? selection.card : selection.original}`,
              onAskSelection
            },
            `${mode}:${chapterIndex}:${activeCardId ?? ""}`
          )
        ] })
      ]
    }
  );
}

// src/client/components/StatsBoard.tsx
var import_react11 = require("react");
var import_jsx_runtime11 = require("react/jsx-runtime");
var STATS_COLLAPSED_KEY = "pdf2card.stats.collapsed.v1";
var EMPTY_COPY = "\u8FD1 30 \u5929\u8FD8\u6CA1\u6709\u9605\u8BFB\u8BB0\u5F55\u3002\u6253\u5F00\u4E00\u672C\u4E66\u8BFB\u4E0A\u51E0\u5206\u949F\uFF0C\u8FD9\u91CC\u5C31\u4F1A\u51FA\u73B0\u3002";
var LEVEL_SWATCHES = [0, 1, 2, 3, HEAT_LEVELS];
function readCollapsed() {
  try {
    return window.localStorage.getItem(STATS_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}
function writeCollapsed(collapsed) {
  try {
    if (collapsed) window.localStorage.setItem(STATS_COLLAPSED_KEY, "1");
    else window.localStorage.removeItem(STATS_COLLAPSED_KEY);
  } catch {
  }
}
function cellLabel(cell) {
  if (cell.day === null || cell.key === null) return null;
  const date = formatDayLabel(cell.key);
  if (cell.level === 0) return `${date} \xB7 \u6CA1\u6709\u9605\u8BFB`;
  const parts = [
    `\u8BFB\u4E86 ${formatStatsDuration(cell.day.readingSeconds)}`,
    `${cell.day.cards} \u5F20\u5361`,
    `${cell.day.books.length} \u672C\u4E66`
  ];
  return cell.isToday ? `\u4ECA\u5929 \xB7 ${date} \xB7 ${parts.join(" \xB7 ")}` : `${date} \xB7 ${parts.join(" \xB7 ")}`;
}
function summaryOf(stats) {
  if (stats.totals.activeDays === 0) return "\u8FD1 30 \u5929\u8FD8\u6CA1\u6709\u9605\u8BFB\u8BB0\u5F55";
  const today = stats.today;
  const parts = [
    today.readingSeconds > 0 ? `\u4ECA\u65E5 ${formatStatsDuration(today.readingSeconds)}` : "\u4ECA\u5929\u8FD8\u6CA1\u8BFB",
    `${today.cards} \u5F20\u5361`,
    `30 \u5929 ${formatStatsDuration(stats.totals.readingSeconds)}`
  ];
  if (stats.streak > 0) parts.push(`\u8FDE\u7EED ${stats.streak} \u5929`);
  return parts.join(" \xB7 ");
}
function Tile({ label, value }) {
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { className: "p2c-stats-tile", children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "p2c-stats-tile-label", children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "p2c-stats-tile-value", children: value })
  ] });
}
function Heatmap({ stats }) {
  const grid = heatGrid(stats.days, stats.today.day);
  const columns = grid.columns.length;
  if (columns === 0) return null;
  const style = { "--p2c-heat-cols": columns };
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "p2c-heat", style, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "p2c-heat-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "p2c-heat-weekdays", "aria-hidden": "true", children: grid.weekdayLabels.map((label, index) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: label }, index)) }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "div",
        {
          className: "p2c-heat-grid",
          role: "group",
          "aria-label": `\u8FD1 30 \u5929\u9605\u8BFB\u70ED\u533A\uFF0C${columns} \u5217\uFF0C\u989C\u8272\u8D8A\u6DF1\u8BFB\u5F97\u8D8A\u591A`,
          children: Array.from({ length: grid.weekdayLabels.length }, (_unusedRow, row) => grid.columns.map((column, columnIndex) => {
            const cell = column[row];
            if (cell === void 0) return null;
            const label = cellLabel(cell);
            if (label === null) {
              return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
                "span",
                {
                  className: "p2c-heat-cell is-out",
                  "aria-hidden": "true"
                },
                `${columnIndex}-${row}`
              );
            }
            return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "span",
              {
                className: `p2c-heat-cell is-${cell.level}${cell.isToday ? " is-today" : ""}`,
                title: label,
                "aria-label": label
              },
              `${columnIndex}-${row}`
            );
          }))
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "p2c-heat-legend", "aria-hidden": "true", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: "\u5C11" }),
      LEVEL_SWATCHES.map((level) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: `p2c-heat-swatch is-${level}` }, level)),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: "\u591A" })
    ] })
  ] });
}
function Totals({ stats }) {
  const totals = stats.totals;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("p", { className: "p2c-stats-totals", children: [
    "\u8FD1 30 \u5929 ",
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: formatStatsDuration(totals.readingSeconds) }),
    " \xB7 ",
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: totals.cards }),
    " \u5F20\u5361",
    " \xB7 ",
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: totals.books }),
    " \u672C\u4E66",
    " \xB7 ",
    "\u6D3B\u8DC3 ",
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: totals.activeDays }),
    " \u5929",
    stats.streak > 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
      " \xB7 \u8FDE\u7EED ",
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("strong", { children: stats.streak }),
      " \u5929"
    ] })
  ] });
}
function StatsBoard({ stats, loading, error, onRefresh, refreshing = false }) {
  const [collapsed, setCollapsed] = (0, import_react11.useState)(readCollapsed);
  const empty = stats !== null && stats.totals.activeDays === 0;
  const showEmpty = stats === null ? !loading && error === null : empty;
  const toggle = (0, import_react11.useCallback)(() => {
    setCollapsed((current) => {
      const next = !current;
      writeCollapsed(next);
      return next;
    });
  }, []);
  const summary = collapsed ? stats !== null ? summaryOf(stats) : loading ? "\u7EDF\u8BA1\u8BFB\u53D6\u4E2D\u2026" : showEmpty ? "\u8FD1 30 \u5929\u8FD8\u6CA1\u6709\u9605\u8BFB\u8BB0\u5F55" : null : null;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
    "section",
    {
      className: `p2c-stats${collapsed ? " is-collapsed" : ""}`,
      "aria-labelledby": "p2c-stats-title",
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("header", { className: "p2c-stats-head", children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("h3", { className: "p2c-stats-title", id: "p2c-stats-title", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
            "button",
            {
              type: "button",
              className: "p2c-stats-toggle",
              onClick: toggle,
              "aria-expanded": !collapsed,
              "aria-controls": "p2c-stats-body",
              "aria-label": collapsed ? "\u5C55\u5F00\u5B66\u4E60\u7EDF\u8BA1" : "\u6536\u8D77\u5B66\u4E60\u7EDF\u8BA1",
              title: collapsed ? "\u5C55\u5F00\u5B66\u4E60\u7EDF\u8BA1" : "\u6536\u8D77\u5B66\u4E60\u7EDF\u8BA1",
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(ChevronDownIcon, { size: 13, className: "p2c-stats-chevron" }),
                /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { children: "\u5B66\u4E60\u7EDF\u8BA1" })
              ]
            }
          ) }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "p2c-stats-window", children: "\u8FD1 30 \u5929" }),
          summary !== null && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "p2c-stats-summary", title: summary, children: summary }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
            "button",
            {
              type: "button",
              className: `p2c-icon-btn p2c-stats-refresh${refreshing ? " is-spinning" : ""}`,
              onClick: onRefresh,
              disabled: loading || refreshing,
              "aria-label": refreshing ? "\u6B63\u5728\u5237\u65B0\u7EDF\u8BA1" : "\u5237\u65B0\u7EDF\u8BA1",
              title: "\u5237\u65B0\u7EDF\u8BA1",
              children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(RefreshIcon, { size: 14 })
            }
          )
        ] }),
        error !== null && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "p2c-stats-error", role: "alert", children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "p2c-stats-error-text", children: error.message }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("span", { className: "p2c-stats-error-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { type: "button", className: "p2c-text-btn", onClick: error.retry, children: "\u91CD\u8BD5" }),
            error.dismiss !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
              "button",
              {
                type: "button",
                className: "p2c-text-btn",
                onClick: error.dismiss,
                "aria-label": "\u5173\u95ED\u7EDF\u8BA1\u63D0\u793A",
                children: "\u5173\u95ED"
              }
            )
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "p2c-stats-body", id: "p2c-stats-body", hidden: collapsed, children: [
          stats !== null && !empty && /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("ul", { className: "p2c-stats-tiles", "aria-label": "\u4ECA\u65E5\u5B66\u4E60", children: [
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Tile, { label: "\u4ECA\u65E5\u9605\u8BFB", value: formatStatsDuration(stats.today.readingSeconds) }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Tile, { label: "\u4ECA\u65E5\u5361\u7247", value: `${stats.today.cards} \u5F20` }),
              /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Tile, { label: "\u4ECA\u65E5\u4E66\u76EE", value: `${stats.today.books.length} \u672C` })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Heatmap, { stats }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Totals, { stats })
          ] }),
          loading && stats === null && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "p2c-stats-loading", role: "status", children: "\u6B63\u5728\u8BFB\u53D6\u8FD1 30 \u5929\u7684\u7EDF\u8BA1\u2026" }),
          showEmpty && /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "p2c-stats-empty", children: EMPTY_COPY })
        ] })
      ]
    }
  );
}

// src/client/components/BookshelfBody.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
function sortBooks(books) {
  return [...books].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt));
}
function looksLikePdf(file) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}
function BookshelfBody({ api, sessionId, onAskSelection } = {}) {
  const client = api ?? httpApi;
  usePluginStyles();
  const [books, setBooks] = (0, import_react12.useState)([]);
  const [status, setStatus] = (0, import_react12.useState)("loading");
  const [loadError, setLoadError] = (0, import_react12.useState)(null);
  const [notice, setNotice] = (0, import_react12.useState)(null);
  const [importing, setImporting] = (0, import_react12.useState)(false);
  const [openingId, setOpeningId] = (0, import_react12.useState)(null);
  const [deletingId, setDeletingId] = (0, import_react12.useState)(null);
  const [readerBook, setReaderBook] = (0, import_react12.useState)(null);
  const [jumpRequest, setJumpRequest] = (0, import_react12.useState)(null);
  const [tasksOpen, setTasksOpen] = (0, import_react12.useState)(false);
  const [taskError, setTaskError] = (0, import_react12.useState)(null);
  const shelfRequest = (0, import_react12.useRef)(0);
  const shelfAbort = (0, import_react12.useRef)(null);
  const openAbort = (0, import_react12.useRef)(null);
  const importAbort = (0, import_react12.useRef)(null);
  const lastFile = (0, import_react12.useRef)(null);
  const autoOpened = (0, import_react12.useRef)(false);
  const jumpToken = (0, import_react12.useRef)(0);
  (0, import_react12.useEffect)(() => () => {
    shelfRequest.current += 1;
    shelfAbort.current?.abort();
    openAbort.current?.abort();
    importAbort.current?.abort();
  }, []);
  const handleBookUpdated = (0, import_react12.useCallback)((updated) => {
    setReaderBook((current) => current !== null && current.id === updated.id ? updated : current);
    setBooks((current) => current.map((book) => book.id === updated.id ? { ...book, cardCount: updated.cardCount, chapterCount: updated.chapterCount } : book));
  }, []);
  const handleBookCount = (0, import_react12.useCallback)((bookId, cardCount) => {
    setBooks((current) => current.map((book) => book.id === bookId ? { ...book, cardCount } : book));
  }, []);
  const generation = useGenerationJobs({
    client,
    ...sessionId === void 0 ? {} : { sessionId },
    bookId: readerBook?.id ?? null,
    onBookUpdated: handleBookUpdated,
    onBookCount: handleBookCount
  });
  const study = useStudyStats({
    api: client,
    book: readerBook === null ? null : { id: readerBook.id, title: readerBook.title }
  });
  const jumpToChapter = (0, import_react12.useCallback)((chapterIndex) => {
    jumpToken.current += 1;
    setJumpRequest({ chapterIndex, token: jumpToken.current });
  }, []);
  const openBook = (0, import_react12.useCallback)(async (id, chapterIndex) => {
    openAbort.current?.abort();
    const controller = new AbortController();
    openAbort.current = controller;
    setOpeningId(id);
    setNotice(null);
    try {
      const detail = await client.getBook(id, controller.signal);
      if (!controller.signal.aborted) {
        setReaderBook(detail);
        if (chapterIndex !== void 0) jumpToChapter(chapterIndex);
        setBooks((current) => current.map((entry) => entry.id === detail.id ? {
          ...entry,
          title: detail.title,
          ...detail.author === void 0 ? {} : { author: detail.author },
          pageCount: detail.pageCount,
          chapterCount: detail.chapterCount,
          cardCount: detail.cardCount,
          detection: detail.detection
        } : entry));
      }
    } catch (error) {
      if (isAbortError(error)) return;
      setNotice({
        message: `\u6253\u5F00\u5931\u8D25\uFF1A${errorMessage(error)}`,
        retry: () => {
          void openBook(id);
        }
      });
    } finally {
      if (!controller.signal.aborted) setOpeningId(null);
    }
  }, [client, jumpToChapter]);
  const loadShelf = (0, import_react12.useCallback)(async (options) => {
    const requestId = shelfRequest.current + 1;
    shelfRequest.current = requestId;
    shelfAbort.current?.abort();
    const controller = new AbortController();
    shelfAbort.current = controller;
    setStatus("loading");
    setLoadError(null);
    try {
      const list = await client.listBooks(controller.signal);
      if (requestId !== shelfRequest.current) return;
      setBooks(sortBooks(list));
      setStatus("ready");
      if (options.autoOpen && !autoOpened.current) {
        autoOpened.current = true;
        const savedId = readProgressState().lastBookId;
        if (savedId !== void 0 && list.some((book) => book.id === savedId)) {
          await openBook(savedId);
        }
      }
    } catch (error) {
      if (isAbortError(error) || requestId !== shelfRequest.current) return;
      setLoadError(errorMessage(error));
      setStatus("error");
    }
  }, [client, openBook]);
  (0, import_react12.useEffect)(() => {
    void loadShelf({ autoOpen: true });
  }, [loadShelf]);
  const runImport = (0, import_react12.useCallback)(async (file) => {
    lastFile.current = file;
    importAbort.current?.abort();
    const controller = new AbortController();
    importAbort.current = controller;
    setImporting(true);
    setNotice(null);
    try {
      const summary = await client.importPdf(file, controller.signal);
      setBooks((current) => sortBooks([summary, ...current.filter((book) => book.id !== summary.id)]));
      setStatus("ready");
      try {
        const detail = await client.getBook(summary.id, controller.signal);
        if (!controller.signal.aborted) setReaderBook(detail);
      } catch (error) {
        if (!isAbortError(error)) {
          setNotice({
            message: `\u5DF2\u5BFC\u5165\u300A${summary.title}\u300B\uFF0C\u4F46\u6253\u5F00\u5931\u8D25\uFF1A${errorMessage(error)}`,
            retry: () => {
              void openBook(summary.id);
            }
          });
        }
      }
    } catch (error) {
      if (!isAbortError(error)) {
        setNotice({
          message: `\u5BFC\u5165\u5931\u8D25\uFF1A${errorMessage(error)}`,
          retry: () => {
            const retryFile = lastFile.current;
            if (retryFile !== null) void runImport(retryFile);
          }
        });
      }
    } finally {
      if (!controller.signal.aborted) setImporting(false);
    }
  }, [client, openBook]);
  const handleFile = (0, import_react12.useCallback)((file) => {
    if (!looksLikePdf(file)) {
      setNotice({ message: "\u53EA\u652F\u6301 PDF \u6587\u4EF6\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002" });
      return;
    }
    void runImport(file);
  }, [runImport]);
  const deleteBook2 = (0, import_react12.useCallback)(async (id) => {
    setDeletingId(id);
    setNotice(null);
    try {
      await client.deleteBook(id);
      forgetReadingProgress(id);
      setBooks((current) => current.filter((book) => book.id !== id));
    } catch (error) {
      setNotice({
        message: `\u5220\u9664\u5931\u8D25\uFF1A${errorMessage(error)}`,
        retry: () => {
          void deleteBook2(id);
        }
      });
    } finally {
      setDeletingId(null);
    }
  }, [client]);
  const openTasks = (0, import_react12.useCallback)(() => {
    setTaskError(null);
    setTasksOpen(true);
  }, []);
  const closeTasks = (0, import_react12.useCallback)(() => {
    setTasksOpen(false);
    setTaskError(null);
  }, []);
  const cancelTask = (0, import_react12.useCallback)((jobId) => {
    setTaskError(null);
    void generation.cancel(jobId).catch((error) => {
      setTaskError(`\u53D6\u6D88\u5931\u8D25\uFF1A${errorMessage(error)}`);
    });
  }, [generation.cancel]);
  const openJobChapter = (0, import_react12.useCallback)((job) => {
    setTasksOpen(false);
    setTaskError(null);
    if (readerBook !== null && readerBook.id === job.bookId) {
      jumpToChapter(job.chapterIndex);
      return;
    }
    void openBook(job.bookId, job.chapterIndex);
  }, [jumpToChapter, openBook, readerBook]);
  const readerGeneration = (0, import_react12.useMemo)(() => readerBook === null ? null : {
    jobs: generation.jobs,
    dismissed: generation.dismissed,
    start: (chapterIndex) => generation.start(readerBook.id, chapterIndex),
    cancel: generation.cancel,
    dismiss: generation.dismiss
  }, [generation.jobs, generation.dismissed, generation.start, generation.cancel, generation.dismiss, readerBook]);
  const showStats = status === "ready" && (books.length > 0 || (study.stats?.totals.activeDays ?? 0) > 0);
  const statsPanel = showStats ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    StatsBoard,
    {
      stats: study.stats,
      loading: study.loading,
      error: study.error,
      onRefresh: study.refresh,
      refreshing: study.refreshing
    }
  ) : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "p2c-root", children: [
    readerBook === null || readerGeneration === null ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Bookshelf,
      {
        books,
        status,
        loadError,
        notice,
        importing,
        openingId,
        deletingId,
        tasksRunning: generation.runningCount,
        tasksTotal: generation.jobs.length,
        onOpenTasks: openTasks,
        onImport: handleFile,
        onRetry: () => {
          void loadShelf({ autoOpen: true });
        },
        onOpen: (id) => {
          void openBook(id);
        },
        onDelete: (id) => {
          void deleteBook2(id);
        },
        onDismissNotice: () => {
          setNotice(null);
        },
        ...statsPanel === void 0 ? {} : { statsPanel }
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Reader,
      {
        book: readerBook,
        api: client,
        ...sessionId === void 0 ? {} : { sessionId },
        ...onAskSelection === void 0 ? {} : { onAskSelection },
        generation: readerGeneration,
        jumpRequest,
        onOpenTasks: openTasks,
        onCardViewed: study.markCard,
        onBack: () => {
          setReaderBook(null);
          setJumpRequest(null);
          setTasksOpen(false);
        }
      },
      readerBook.id
    ),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      GenerationTasks,
      {
        open: tasksOpen,
        jobs: generation.jobs,
        error: taskError ?? generation.error,
        onClose: closeTasks,
        onCancel: cancelTask,
        onOpenJob: openJobChapter
      }
    )
  ] });
}

// src/client/components/OpenBookshelfButton.tsx
var import_jsx_runtime13 = require("react/jsx-runtime");
function OpenBookshelfButton({ open }) {
  usePluginStyles();
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    "button",
    {
      type: "button",
      className: "p2c-header-trigger",
      onClick: () => {
        open?.();
      },
      "aria-label": meta.title,
      title: meta.title,
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(ShelfIcon, { size: 16 })
    }
  );
}

// src/client/index.tsx
var TAB_ID = "dsh-pdf2card";
var TAB_KIND = "pdf2card";
var inject = ["slots", "sidebarRight", "sidebarRightTabs", "sessions", "workspaces", "conversation", "uiWorkspace"];
async function resolveReaderWorkspace(ctx) {
  const existing = ctx.workspaces.list.getSnapshot().items.find((item) => item.title === READER_WORKSPACE_NAME);
  if (existing !== void 0) return existing.workspaceId;
  const path = await prepareReaderWorkspace();
  const workspace = await ctx.workspaces.create({ path });
  return workspace.workspaceId;
}
async function openQuoteSession(ctx, workspaceId, quote) {
  const id = await ctx.sessions.create({ workspaceId });
  const reference = ctx.sessions.retain(id, { source: "controllerOperation" });
  try {
    const input = ctx.conversation.input.for(reference.binding.ctx);
    const inserted = input.insertQuote(quote.text, {
      label: selection.quoteLabel,
      title: quote.title,
      detail: quote.detail,
      body: quote.text
    });
    if (!inserted) {
      const quoted = quote.text.split(/\r?\n/).map((line) => `> ${line}`).join("\n");
      input.setDraft(`${quote.title} \xB7 ${quote.detail}

${quoted}

`);
    }
    ctx.uiWorkspace.openSession(id);
  } finally {
    reference.release();
  }
}
function apply(ctx) {
  let resolvingWorkspace;
  const getWorkspace = () => {
    resolvingWorkspace ??= resolveReaderWorkspace(ctx).finally(() => {
      resolvingWorkspace = void 0;
    });
    return resolvingWorkspace;
  };
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: TAB_KIND,
    keepMounted: true,
    priority: "extension",
    title: () => meta.title,
    guide: [{
      id: "shelf",
      order: 35,
      title: () => meta.title,
      description: () => "\u5BFC\u5165 PDF\uFF0C\u5361\u7247 / \u539F\u6587\u53CC\u6A21\u5F0F\u9605\u8BFB",
      icon: ShelfIcon
    }]
  }), "pdf2card: tab type");
  ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    {
      name: "sidebar.right.pane.tab",
      key: TAB_ID,
      inject: (sessionId) => ({
        sessionId,
        onAskSelection: async (quote) => openQuoteSession(ctx, await getWorkspace(), quote)
      })
    },
    BookshelfBody
  )), "pdf2card: tab body");
  ctx.effect(() => ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register(
    {
      name: "conversation.session.header.utilities",
      id: "pdf2card.open",
      order: 20,
      inject: (sessionId) => ({
        open: () => {
          ctx.sidebarRight.openTabIn(sessionId, TAB_KIND);
        }
      })
    },
    OpenBookshelfButton
  )), "pdf2card: header entry");
}
return module.exports; } });
//# sourceMappingURL=client.js.map
