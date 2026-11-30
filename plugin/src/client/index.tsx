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
import { meta } from '../../locale/zh.json'
import type { ClientContext } from './contract.ts'
import { BookshelfBody } from './components/BookshelfBody.tsx'
import { OpenBookshelfButton } from './components/OpenBookshelfButton.tsx'
import { ShelfIcon } from './icons.tsx'

const TAB_ID = 'dsh-pdf2card'
const TAB_KIND = 'pdf2card'

export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']

export function apply(ctx: ClientContext): void {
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
      // The reader hands this id to POST /generate so the host uses the
      // chatting Session's model; rendering works without it too.
      inject: (sessionId: string) => ({ sessionId }),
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
