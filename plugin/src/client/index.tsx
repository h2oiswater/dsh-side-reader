/**
 * Browser plugin entry for the DSH Web client.
 *
 * Three registrations, each owned by the plugin's effect scope:
 * 1. the right-Sidebar tab type (with its guide entry),
 * 2. the tab body, keyed by the definition id,
 * 3. a conversation-header shortcut that opens the tab in that Session.
 *
 * `inject` is resolved by the client module loader before `apply` runs, so all
 * three services exist by the time the seats are registered.
 */
import { meta, selection as labels } from '../../locale/zh.json'
import type { ClientContext, ReadingQuote } from './contract.ts'
import { prepareReaderWorkspace } from './api.ts'
import { READER_WORKSPACE_NAME } from '../shared/reader-workspace.ts'
import { BookshelfBody } from './components/BookshelfBody.tsx'
import { OpenBookshelfButton } from './components/OpenBookshelfButton.tsx'
import { ShelfIcon } from './icons.tsx'

const TAB_ID = 'dsh-pdf2card'
const TAB_KIND = 'pdf2card'

export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs', 'sessions', 'workspaces', 'conversation', 'uiWorkspace']

async function resolveReaderWorkspace(ctx: ClientContext): Promise<string> {
  const existing = ctx.workspaces.list.getSnapshot().items.find(item => item.title === READER_WORKSPACE_NAME)
  if (existing !== undefined) return existing.workspaceId

  const path = await prepareReaderWorkspace()
  const workspace = await ctx.workspaces.create({ path })
  return workspace.workspaceId
}

async function openQuoteSession(ctx: ClientContext, workspaceId: string, quote: ReadingQuote): Promise<void> {
  const id = await ctx.sessions.create({ workspaceId })
  const reference = ctx.sessions.retain(id, { source: 'controllerOperation' })
  try {
    const input = ctx.conversation.input.for(reference.binding.ctx)
    const inserted = input.insertQuote(quote.text, {
      label: labels.quoteLabel,
      title: quote.title,
      detail: quote.detail,
      body: quote.text,
    })
    if (!inserted) {
      const quoted = quote.text.split(/\r?\n/).map(line => `> ${line}`).join('\n')
      input.setDraft(`${quote.title} · ${quote.detail}\n\n${quoted}\n\n`)
    }
    ctx.uiWorkspace.openSession(id)
  } finally {
    reference.release()
  }
}

export function apply(ctx: ClientContext): void {
  let resolvingWorkspace: Promise<string> | undefined
  const getWorkspace = (): Promise<string> => {
    resolvingWorkspace ??= resolveReaderWorkspace(ctx).finally(() => { resolvingWorkspace = undefined })
    return resolvingWorkspace
  }

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: TAB_ID,
    kind: TAB_KIND,
    keepMounted: true,
    priority: 'extension',
    title: () => meta.title,
    guide: [{
      id: 'shelf',
      order: 35,
      title: () => meta.title,
      description: () => '导入 PDF，卡片 / 原文双模式阅读',
      icon: ShelfIcon,
    }],
  }), 'pdf2card: tab type')

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    {
      name: 'sidebar.right.pane.tab',
      key: TAB_ID,
      inject: (sessionId: string) => ({
        sessionId,
        onAskSelection: async (quote: ReadingQuote) => openQuoteSession(ctx, await getWorkspace(), quote),
      }),
    },
    BookshelfBody,
  )), 'pdf2card: tab body')

  ctx.effect(() => ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register(
    {
      name: 'conversation.session.header.utilities',
      id: 'pdf2card.open',
      order: 20,
      inject: (sessionId: string) => ({
        open: () => { ctx.sidebarRight.openTabIn(sessionId, TAB_KIND) },
      }),
    },
    OpenBookshelfButton,
  )), 'pdf2card: header entry')
}
