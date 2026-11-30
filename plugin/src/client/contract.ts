/**
 * The slice of the DSH client runtime this plugin talks to, declared locally.
 *
 * The plugin is built outside the DSH monorepo and its bundle keeps every
 * `@deepseek-ai/*` import external (types only, and not even resolved at build
 * time). These structural declarations mirror the shipped contracts in
 * `dsh-client-ui-slots`, `dsh-client-ui-sidebar-right` and `@deepseek-ai/cordis`
 * so the client half can be strict without pulling a runtime dependency in.
 */
import type { ComponentType } from 'react'

/** A teardown callback returned by every registration/injection in DSH. */
export interface Disposer {
  (): void
}

/** Props every inline-SVG icon accepts (matches `dsh-client-ui-primitives`). */
export interface IconProps {
  /** Square edge in px. */
  size?: number
  /** Extra class for placement; color rides `currentColor`. */
  className?: string
}

/** One entry capsule the right Sidebar's guide page offers for this tab type. */
export interface GuideEntry {
  id: string
  order: number
  title: () => string
  description?: () => string
  icon?: ComponentType<IconProps>
}

/** Static face of a right-Sidebar tab type. */
export interface TabDefinition {
  id: string
  kind: string
  keepMounted?: boolean
  priority?: 'extension' | 'builtin' | 'fallback'
  title: () => string
  guide?: readonly GuideEntry[]
}

/** Registration options shared by the slots this plugin fills. */
export interface SlotRegistration {
  name: string
  key?: string
  id?: string
  order?: number
  inject?: (sessionId: string) => unknown
}

/** The slots seat used by the plugin entry. */
export interface SlotsApi {
  inject(name: string, initialize: () => Disposer): Disposer
  register<P>(registration: SlotRegistration, component: ComponentType<P>): Disposer
}

/** The right Sidebar's tab-type registry. */
export interface SidebarRightTabsApi {
  register(definition: TabDefinition): Disposer
}

/** The right Sidebar navigation controller, session-scoped form. */
export interface SidebarRightApi {
  openTabIn(sessionId: string, kind: string): void
}

export interface ReadingQuote {
  text: string
  title: string
  detail: string
}

/** The Cordis context a browser plugin's `apply` receives. */
export interface ClientContext {
  slots: SlotsApi
  sidebarRightTabs: SidebarRightTabsApi
  sidebarRight: SidebarRightApi
  workspaces: {
    list: { getSnapshot(): { items: readonly { workspaceId: string; title: string }[] } }
    create(input: { path: string }): Promise<{ workspaceId: string }>
  }
  sessions: {
    create(options: { workspaceId: string }): Promise<string>
    retain(id: string, options: { source: 'controllerOperation' }): {
      binding: { ctx: object }
      release(): void
    }
  }
  conversation: {
    input: {
      for(scope: object): {
        insertQuote(text: string, summary: { label: string; title: string; detail: string; body: string }): boolean
        setDraft(text: string): void
      }
    }
  }
  uiWorkspace: { openSession(id: string): void }
  effect(setup: () => Disposer, label?: string): Disposer
}
