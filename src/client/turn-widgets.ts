import type { ConversationNodeDefinitionInput } from '../types/client.js'
import {
  PLUGIN_WIDGET_EVENT_TYPE,
  isVisualizerWidgetRecord,
  type VisualizerWidgetRecord,
} from '../widget-record.js'

export const VISUALIZER_NODE_KIND = 'visualizer-widget' as const

export interface PendingWidgetCall {
  readonly title: string
  readonly widget_code: string
}

export interface VisualizerWidgetNodeState {
  readonly id: string
  readonly callId?: string
  readonly anchorSeq: number
  readonly pending?: PendingWidgetCall
  readonly record?: VisualizerWidgetRecord
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readTurnNumber(data: unknown): number | undefined {
  if (!isPlainObject(data)) return undefined
  const turn = data.turn
  return typeof turn === 'number' && Number.isFinite(turn) ? turn : undefined
}

function readToolResultMessage(data: unknown): Record<string, unknown> | undefined {
  if (!isPlainObject(data)) return undefined
  return isPlainObject(data.message) ? data.message : undefined
}

function readToolResultCallId(message: Record<string, unknown>): string | undefined {
  const source = isPlainObject(message.source) ? message.source : undefined
  const callId = source?.callId
  return typeof callId === 'string' && callId.length > 0 ? callId : undefined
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
  VisualizerWidgetNodeState,
  VisualizerWidgetRecord
> = {
  kind: VISUALIZER_NODE_KIND,
  target: 'chat',
  match: (event) => {
    if (event.type === PLUGIN_WIDGET_EVENT_TYPE) {
      if (!isVisualizerWidgetRecord(event.data)) return null
      const id = event.data.callId ? `call:${event.data.callId}` : event.data.id
      return { id, role: 'start' }
    }

    if (event.type === 'tool/call') {
      if (!isPlainObject(event.data) || event.data.name !== 'render_widget') return null
      const callId = event.data.callId
      if (typeof callId !== 'string' || callId.length === 0) return null
      return { id: `call:${callId}`, role: 'start' }
    }

    if (
      event.type === 'tool/result' &&
      (event.surfaceOp === undefined || event.surfaceOp === 'append')
    ) {
      const message = readToolResultMessage(event.data)
      const callId = message ? readToolResultCallId(message) : undefined
      return callId ? { id: `call:${callId}`, role: 'update' } : null
    }

    return null
  },
  start: (context, match) => {
    if (
      match.event.type === PLUGIN_WIDGET_EVENT_TYPE &&
      isVisualizerWidgetRecord(match.event.data)
    ) {
      return {
        id: context.id,
        ...(match.event.data.callId ? { callId: match.event.data.callId } : {}),
        anchorSeq: match.event.seq,
        record: match.event.data,
      }
    }

    if (match.event.type === 'tool/call' && isPlainObject(match.event.data)) {
      const parsed = parseRenderWidgetArguments(match.event.data.arguments)
      return {
        id: context.id,
        callId: String(match.event.data.callId),
        anchorSeq: match.event.seq,
        ...(parsed ? { pending: parsed } : {}),
      }
    }

    throw new Error('visualizer widget node requires a widget event or render_widget call')
  },
  update: (context, match) => {
    if (
      match.event.type === PLUGIN_WIDGET_EVENT_TYPE &&
      isVisualizerWidgetRecord(match.event.data)
    ) {
      return {
        ...context.state,
        anchorSeq: match.event.seq,
        record: match.event.data,
      }
    }

    if (match.event.type === 'tool/result') {
      if (context.state.record) return context.state

      const message = readToolResultMessage(match.event.data)
      if (!message || message.isError === true || !context.state.pending) {
        return context.state
      }

      const turn = readTurnNumber(match.event.data)
      return {
        ...context.state,
        anchorSeq: match.event.seq,
        record: {
          id: context.id,
          ...(typeof turn === 'number' ? { turn } : {}),
          ...(context.state.callId ? { callId: context.state.callId } : {}),
          title: context.state.pending.title,
          widget_code: context.state.pending.widget_code,
        },
      }
    }

    return context.state
  },
  buildViewNode: (context) => {
    if (!context.state?.record) return null
    return {
      key: context.key,
      kind: VISUALIZER_NODE_KIND,
      id: context.id,
      target: 'chat',
      anchorSeq: context.state.anchorSeq,
      location: context.start?.location ?? context.matches[0]?.location ?? { kind: 'unresolved' },
      visibility: 'visible',
      groupTree: 'turn',
      data: context.state.record,
    }
  },
}
