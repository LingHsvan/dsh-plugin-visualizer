import type { ConversationNodeDefinitionInput } from '../types/client.js'
import {
  PLUGIN_WIDGET_EVENT_TYPE,
  isVisualizerWidgetRecord,
  type VisualizerWidgetRecord,
} from '../widget-record.js'

export const VISUALIZER_CONVERSATION_KIND = 'visualizer' as const

export interface VisualizerTurnState {
  readonly turn: number
  readonly widgets: readonly VisualizerWidgetRecord[]
}

const EMPTY_WIDGETS: readonly VisualizerWidgetRecord[] = []

function readTurnStartNumber(data: unknown): number | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined
  const turn = (data as { readonly turn?: unknown }).turn
  return typeof turn === 'number' && Number.isFinite(turn) ? turn : undefined
}

export const visualizerDefinition: ConversationNodeDefinitionInput<
  VisualizerTurnState,
  readonly VisualizerWidgetRecord[]
> = {
  kind: VISUALIZER_CONVERSATION_KIND,
  match: (event) => {
    if (event.type === 'turn/start') {
      const turn = readTurnStartNumber(event.data)
      return turn === undefined ? null : { id: String(turn), role: 'start' }
    }
    if (event.type === PLUGIN_WIDGET_EVENT_TYPE) {
      if (!isVisualizerWidgetRecord(event.data) || event.data.turn === undefined) {
        return null
      }
      return { id: String(event.data.turn), role: 'update' }
    }
    return null
  },
  start: (_context, match) => {
    if (match.event.type !== 'turn/start') {
      throw new Error('visualizer turn start requires turn/start')
    }
    const turn = readTurnStartNumber(match.event.data)
    if (turn === undefined) {
      throw new Error('visualizer turn/start event missing numeric turn')
    }
    return {
      turn,
      widgets: EMPTY_WIDGETS,
    }
  },
  update: (context, match) => {
    if (match.event.type !== PLUGIN_WIDGET_EVENT_TYPE) {
      return context.state
    }
    if (!isVisualizerWidgetRecord(match.event.data)) {
      return context.state
    }
    const record = match.event.data
    if (context.state.widgets.some((existing) => existing.id === record.id)) {
      return context.state
    }
    return {
      ...context.state,
      widgets: [...context.state.widgets, record],
    }
  },
  buildLocationData: (context, scope, previous) => {
    if (scope !== 'turn' || context.state === undefined) return null
    if (
      previous !== undefined &&
      previous.kind === 'turn' &&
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
