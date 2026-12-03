export const PLUGIN_WIDGET_EVENT_TYPE = 'plugin:visualizer/widget' as const

export interface VisualizerWidgetRecord {
  readonly id: string
  readonly turn?: number
  readonly callId?: string
  readonly title: string
  readonly widget_code: string
  readonly cwd?: string
}

export function isVisualizerWidgetRecord(value: unknown): value is VisualizerWidgetRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const obj = value as Record<string, unknown>
  if (typeof obj.id !== 'string' || obj.id.trim().length === 0) {
    return false
  }
  if (typeof obj.title !== 'string' || obj.title.trim().length === 0) {
    return false
  }
  if (typeof obj.widget_code !== 'string' || obj.widget_code.trim().length === 0) {
    return false
  }
  if (obj.turn !== undefined && (typeof obj.turn !== 'number' || !Number.isFinite(obj.turn))) {
    return false
  }
  if (obj.callId !== undefined && typeof obj.callId !== 'string') {
    return false
  }
  if (obj.cwd !== undefined && typeof obj.cwd !== 'string') {
    return false
  }
  return true
}
