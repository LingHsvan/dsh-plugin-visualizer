import type { VisualizerWidgetRecord } from '../widget-record.js'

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

export interface TurnDataStore {
  get(key: string): unknown
}

export interface TurnLocation {
  readonly data: TurnDataStore
}

export interface TurnTailOwnerProps {
  readonly turn: TurnLocation
  readonly seq: number
  readonly openFile: (path: string) => void
}

export interface TurnTailViewProps extends TurnTailOwnerProps {
  readonly sessionId: string
  readonly useSessions?: (<T>(selector: (state: { byId: Record<string, { cwd?: string } | undefined> }) => T) => T) | undefined
}

export interface ChatNodeViewProps {
  readonly node: {
    readonly kind: string
    readonly data: VisualizerWidgetRecord
  }
  readonly sessionId: string
  readonly cwd?: string | undefined
  readonly useSessions?: (<T>(selector: (state: { byId: Record<string, { cwd?: string } | undefined> }) => T) => T) | undefined
}

export interface ConversationSessionEventEnvelope {
  readonly type: string
  readonly seq: number
  readonly time: number
  readonly data?: unknown
  readonly ignorable?: boolean
  readonly surfaceOp?: string
}

export interface ConversationNodeMatchResult {
  readonly id: string
  readonly role: 'start' | 'update'
}

export interface ConversationNodeContext<TState> {
  readonly key: string
  readonly id: string
  readonly state: TState | undefined
  readonly start?: {
    readonly event: ConversationSessionEventEnvelope
    readonly location?: unknown
  }
  readonly matches: readonly {
    readonly event: ConversationSessionEventEnvelope
    readonly location?: unknown
  }[]
}

export interface ConversationNodeStartContext {
  readonly id: string
}

export interface ConversationNodeUpdateContext<TState> {
  readonly id: string
  readonly state: TState
}

export interface ConversationLocationData<TValue> {
  readonly kind: 'turn'
  readonly turn: number
  readonly key: string
  readonly value: TValue
}

export interface ConversationNodeDefinitionInput<TState, TValue = TState> {
  readonly kind: string
  readonly target?: string
  match(event: ConversationSessionEventEnvelope): ConversationNodeMatchResult | null
  start(
    context: ConversationNodeStartContext,
    match: { readonly event: ConversationSessionEventEnvelope },
  ): TState
  update(
    context: ConversationNodeUpdateContext<TState>,
    match: { readonly event: ConversationSessionEventEnvelope },
  ): TState
  buildLocationData?(
    context: { readonly id: string; readonly state: TState | undefined },
    scope: 'turn' | 'step' | 'session',
    previous: ConversationLocationData<TValue> | null | undefined,
  ): ConversationLocationData<TValue> | null
  buildViewNode?(context: ConversationNodeContext<TState>): unknown
}

export interface ClientUiConversationService {
  readonly events: {
    register<TState, TValue = TState>(definition: ConversationNodeDefinitionInput<TState, TValue>): () => void
  }
}

export interface ClientConversationService {
  send(text: string): Promise<void>
}

export interface ClientSessionScope {
  get(serviceName: string): unknown
}

export interface ClientSessionsService {
  scope(id: string): ClientSessionScope | undefined
}

export type ClientLocaleDict = Record<string, string>

export interface ClientLocaleService {
  register?(ns: string, dicts: Readonly<Record<'en' | 'zh', ClientLocaleDict>>): () => void
  bind?(ns: string): (key: string, params?: Record<string, string>) => string
  subscribe?(listener: () => void): () => void
  getSnapshot?(): { readonly active?: string; readonly revision?: number }
}

export interface ClientRemoteService {
  readonly $host?: {
    readonly home?: string
  }
}

export interface ClientSlotsService {
  inject(name: string, setup: () => Iterable<() => void> | (() => void)): () => void
  register(
    options:
      | {
          name: string
          key: string
          order?: number
          inject?: (sessionId: string) => Record<string, unknown>
        }
      | {
          name: string
          id: string
          order?: number
          inject?: (sessionId: string) => Record<string, unknown>
        },
    component: unknown,
  ): () => void
}

export interface ClientPluginContext {
  effect(fn: () => void | (() => void), label?: string): () => void
  get?(serviceName: string): unknown
  slots: ClientSlotsService
  sessions: ClientSessionsService
  uiConversation: ClientUiConversationService
}
