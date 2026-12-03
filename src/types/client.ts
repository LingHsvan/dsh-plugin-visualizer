export interface PartialArgumentsView {
  has(key: string): boolean
  complete(key: string): boolean
  text(key: string): string | undefined
  value(key: string): unknown
  keys(): readonly string[]
  closed(): boolean
}

export interface PreparingToolCall {
  readonly phase: 'preparing'
  readonly callId: string
  readonly name: string
  readonly turn: number
  readonly step: number
  readonly time: number
  readonly args: PartialArgumentsView
}

export interface StartedToolCall {
  readonly phase: 'start'
  readonly callId: string
  readonly name: string
  readonly argsRaw: string
  readonly turn: number
  readonly step: number
  readonly time: number
  readonly args: PartialArgumentsView
}

export interface ToolResultNode {
  readonly kind: 'tool-result'
  readonly seq: number
  readonly time: number
  readonly callId: string
  readonly name: string
  readonly args: PartialArgumentsView
  readonly call: { readonly name: string; readonly argsRaw: string } | null
  readonly content: readonly { readonly type: string; readonly text?: string; [key: string]: unknown }[]
  readonly isError: boolean
  readonly error?: { readonly name: string; readonly code: string; readonly reason?: string }
}

export interface DisclosureController {
  readonly expanded: boolean
  readonly setExpanded: (open: boolean) => void
  readonly toggle: () => void
}

export interface ToolCallCommonViewProps {
  readonly useDisclosure: () => DisclosureController
  readonly callId: string
  readonly toolName: string
  readonly sessionId?: string | undefined
  readonly cwd?: string | undefined
  readonly home?: string | undefined
  readonly useSession?: (<T>(selector: (session: { cwd?: string } | undefined) => T) => T) | undefined
  readonly useSessions?: (<T>(selector: (state: { byId: Record<string, { cwd?: string } | undefined> }) => T) => T) | undefined
}

export type ToolCallPhaseViewProps =
  | { readonly phase: 'preparing'; readonly block: PreparingToolCall }
  | { readonly phase: 'start'; readonly block: StartedToolCall }
  | { readonly phase: 'result'; readonly block: ToolResultNode }

export type ToolCallViewProps = ToolCallCommonViewProps & ToolCallPhaseViewProps

export interface ClientConversationService {
  send(text: string): Promise<void>
}

export interface ClientSessionScope {
  get(serviceName: string): unknown
}

export interface ClientSessionsService {
  scope(id: string): ClientSessionScope | undefined
}

export interface ClientSlotsService {
  inject(name: string, setup: () => Iterable<() => void> | (() => void)): () => void
  register(
    options: {
      name: string
      key: string
      order?: number
      inject?: (sessionId: string) => Record<string, unknown>
    },
    component: unknown,
  ): () => void
}

export interface ClientPluginContext {
  effect(fn: () => void | (() => void)): () => void
  slots: ClientSlotsService
  sessions: ClientSessionsService
}
