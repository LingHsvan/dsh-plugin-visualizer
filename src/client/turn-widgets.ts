import type { ConversationNodeDefinitionInput } from '../types/client.js'
import {
  PLUGIN_WIDGET_EVENT_TYPE,
  isVisualizerWidgetRecord,
  type VisualizerWidgetRecord,
} from '../widget-record.js'

export const VISUALIZER_CONVERSATION_KIND = 'visualizer' as const

export interface PendingWidgetCall {
  readonly title: string
  readonly widget_code: string
}

export interface VisualizerTurnState {
  readonly turn: number
  readonly calls: ReadonlyMap<string, PendingWidgetCall>
  readonly widgets: readonly VisualizerWidgetRecord[]
}

const EMPTY_WIDGETS: readonly VisualizerWidgetRecord[] = []

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readTurnNumber(data: unknown): number | undefined {
  if (!isPlainObject(data)) return undefined
  const turn = data.turn
  return typeof turn === 'number' && Number.isFinite(turn) ? turn : undefined
}

function parseRenderWidgetArguments(raw: unknown): PendingWidgetCall | undefined {
  if (typeof raw !== 'string' || raw.length === 0) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!isPlainObject(parsed)) return undefined
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : ''
    const widgetCode = typeof parsed.widget_code === 'string' ? parsed.widget_code : ''
    if (title.length === 0 || widgetCode.trim().length === 0) {
      return undefined
    }
    return { title, widget_code: widgetCode }
  } catch {
    return undefined
  }
}

export const visualizerDefinition: ConversationNodeDefinitionInput<
  VisualizerTurnState,
  readonly VisualizerWidgetRecord[]
> = {
  kind: VISUALIZER_CONVERSATION_KIND,
  match: (event) => {
    if (event.type === 'turn/start') {
      const turn = readTurnNumber(event.data)
      return turn === undefined ? null : { id: String(turn), role: 'start' }
    }
    if (event.type === PLUGIN_WIDGET_EVENT_TYPE) {
      if (!isVisualizerWidgetRecord(event.data) || event.data.turn === undefined) {
        return null
      }
      return { id: String(event.data.turn), role: 'update' }
    }
    if (event.type === 'tool/call') {
      const turn = readTurnNumber(event.data)
      return turn === undefined ? null : { id: String(turn), role: 'update' }
    }
    if (
      event.type === 'tool/result' &&
      (event.surfaceOp === undefined || event.surfaceOp === 'append')
    ) {
      const turn = readTurnNumber(event.data)
      return turn === undefined ? null : { id: String(turn), role: 'update' }
    }
    return null
  },
  start: (_context, match) => {
    if (match.event.type !== 'turn/start') {
      throw new Error('visualizer turn start requires turn/start')
    }
    const turn = readTurnNumber(match.event.data)
    if (turn === undefined) {
      throw new Error('visualizer turn/start event missing numeric turn')
    }
    return {
      turn,
      calls: new Map(),
      widgets: EMPTY_WIDGETS,
    }
  },
  update: (context, match) => {
    if (match.event.type === 'tool/call') {
      if (!isPlainObject(match.event.data)) {
        return context.state
      }
      if (match.event.data.name !== 'render_widget') {
        return context.state
      }
      const callId = typeof match.event.data.callId === 'string' ? match.event.data.callId : ''
      if (callId.length === 0) {
        return context.state
      }
      const parsed = parseRenderWidgetArguments(match.event.data.arguments)
      if (!parsed) {
        return context.state
      }
      const nextCalls = new Map(context.state.calls)
      nextCalls.set(callId, parsed)
      return {
        ...context.state,
        calls: nextCalls,
      }
    }

    if (match.event.type === PLUGIN_WIDGET_EVENT_TYPE) {
      if (!isVisualizerWidgetRecord(match.event.data)) {
        return context.state
      }
      const record = match.event.data
      if (context.state.widgets.some((existing) => existing.id === record.id)) {
        return context.state
      }
      if (typeof record.callId === 'string' && record.callId.length > 0) {
        const existingIndex = context.state.widgets.findIndex(
          (existing) => existing.callId === record.callId,
        )
        if (existingIndex !== -1) {
          const nextWidgets = [...context.state.widgets]
          nextWidgets[existingIndex] = record
          return {
            ...context.state,
            widgets: nextWidgets,
          }
        }
      }
      return {
        ...context.state,
        widgets: [...context.state.widgets, record],
      }
    }

    if (match.event.type === 'tool/result') {
      if (match.event.surfaceOp !== undefined && match.event.surfaceOp !== 'append') {
        return context.state
      }
      if (!isPlainObject(match.event.data)) {
        return context.state
      }
      const message = isPlainObject(match.event.data.message) ? match.event.data.message : undefined
      if (!message || message.isError === true) {
        return context.state
      }
      const source = isPlainObject(message.source) ? message.source : undefined
      const callId = String(source?.callId ?? '')
      if (callId.length === 0) {
        return context.state
      }
      const pending = context.state.calls.get(callId)
      if (!pending) {
        return context.state
      }
      if (context.state.widgets.some((existing) => existing.callId === callId)) {
        return context.state
      }
      return {
        ...context.state,
        widgets: [
          ...context.state.widgets,
          {
            id: `call:${callId}`,
            turn: context.state.turn,
            callId,
            title: pending.title,
            widget_code: pending.widget_code,
          },
        ],
      }
    }

    return context.state
  },
  buildLocationData: (context, scope, previous) => {
    if (scope !== 'turn' || context.state === undefined || context.state.widgets.length === 0) {
      return null
    }
    if (
      previous?.kind === 'turn' &&
      previous.turn === context.state.turn &&
      previous.key === VISUALIZER_CONVERSATION_KIND &&
      previous.value === context.state.widgets
    ) {
      return previous
    }
    return {
      kind: 'turn',
      turn: context.state.turn,
      key: VISUALIZER_CONVERSATION_KIND,
      value: context.state.widgets,
    }
  },
}

export function widgetsForTurn(raw: unknown): readonly VisualizerWidgetRecord[] {
  if (!Array.isArray(raw)) return EMPTY_WIDGETS
  return raw.filter(isVisualizerWidgetRecord)
}
