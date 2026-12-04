import { randomUUID } from 'node:crypto'
import * as dshSession from '@deepseek-ai/dsh-session'
import { defineTool, ToolArgsError } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import {
  VISUALIZER_MODULES,
  buildVisualizerGuide,
  isVisualizerModule,
  loadGuideSections,
  type VisualizerModule,
} from './guide.js'
import { PLUGIN_WIDGET_EVENT_TYPE, type VisualizerWidgetRecord } from './widget-record.js'
import { registerVisualizerSkillProvider } from './skill.js'

export const name = 'dsh-plugin-visualizer'
export const inject = ['tools', 'skills'] as const

interface SessionEventLike {
  readonly type?: unknown
  readonly data?: unknown
}

interface SessionLike {
  readonly header?: { readonly cwd?: unknown }
  readonly meta?: { readonly cwd?: unknown }
  snapshotEvents?(): readonly SessionEventLike[]
  readonly events?: readonly SessionEventLike[]
  append?(type: string, data: unknown): unknown
}

interface AgentServiceLike {
  turnBoundaryOf?(session: unknown): { readonly openTurnStartSeq?: number | null; readonly lastTurn?: number }
}

type AppendPluginRecordFn = (session: dshSession.Session, type: `plugin:${string}`, data: unknown) => unknown

function resolveTurnFromContext(ctx: Context, session: unknown): number | undefined {
  const ctxWithGet = ctx as unknown as { get?(key: string): unknown }
  const agents = ctxWithGet.get?.('agents') as AgentServiceLike | undefined
  if (!agents || typeof agents.turnBoundaryOf !== 'function') {
    return undefined
  }
  try {
    const boundary = agents.turnBoundaryOf(session)
    if (
      boundary &&
      boundary.openTurnStartSeq !== null &&
      typeof boundary.lastTurn === 'number' &&
      Number.isFinite(boundary.lastTurn)
    ) {
      return boundary.lastTurn
    }
  } catch {
    return undefined
  }
  return undefined
}

function resolveTurnFromSession(session: SessionLike): number | undefined {
  const events =
    typeof session.snapshotEvents === 'function'
      ? session.snapshotEvents()
      : Array.isArray(session.events)
        ? session.events
        : undefined
  if (!events) return undefined

  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i]
    if (!event) continue
    if (event.type === 'turn/end') break
    if (event.type === 'turn/start') {
      const turn = (event.data as { readonly turn?: unknown } | undefined)?.turn
      if (typeof turn === 'number' && Number.isFinite(turn)) {
        return turn
      }
      break
    }
  }
  return undefined
}

function resolveSessionCwd(session: SessionLike): string | undefined {
  const headerCwd = session.header?.cwd
  if (typeof headerCwd === 'string' && headerCwd.trim().length > 0) {
    return headerCwd
  }
  const metaCwd = session.meta?.cwd
  if (typeof metaCwd === 'string' && metaCwd.trim().length > 0) {
    return metaCwd
  }
  return undefined
}

function appendWidgetRecord(session: SessionLike, payload: VisualizerWidgetRecord): void {
  const appendPluginRecord = (dshSession as unknown as { appendPluginRecord?: AppendPluginRecordFn }).appendPluginRecord
  if (typeof appendPluginRecord === 'function' && session instanceof dshSession.Session) {
    appendPluginRecord(session, PLUGIN_WIDGET_EVENT_TYPE, payload)
    return
  }
  if (typeof session.append === 'function') {
    session.append(PLUGIN_WIDGET_EVENT_TYPE, payload)
  }
}

function hasSuccessfulGuideRead(session: SessionLike): boolean {
  const events =
    typeof session.snapshotEvents === 'function'
      ? session.snapshotEvents()
      : Array.isArray(session.events)
        ? session.events
        : undefined
  if (!Array.isArray(events)) return false

  const nativeCallIds = new Set<string>()
  for (const event of events) {
    if (!event) continue
    const data = event.data as
      | {
          readonly name?: unknown
          readonly callId?: unknown
          readonly isError?: unknown
          readonly message?: {
            readonly source?: { readonly callId?: unknown }
            readonly toolCallId?: unknown
            readonly callId?: unknown
            readonly isError?: unknown
          }
        }
      | undefined
    if (
      event.type === 'tool/ptc-dispatch' &&
      data?.name === 'visualizer_read_me' &&
      data.isError === false
    ) {
      return true
    }
    if (event.type === 'tool/call' && data?.name === 'visualizer_read_me' && typeof data.callId === 'string') {
      nativeCallIds.add(data.callId)
      continue
    }
    if (event.type === 'tool/result') {
      const message = data?.message
      // Real DSH `tool/result` events expose the call id as `message.source.callId`
      // (plus `message.toolCallId`); legacy/simplified shapes use `message.callId`.
      const callId = message?.source?.callId ?? message?.toolCallId ?? message?.callId
      if (typeof callId === 'string' && nativeCallIds.has(callId) && message?.isError !== true) {
        return true
      }
    }
  }
  return false
}

export interface CreateVisualizerToolsOptions {
  readonly guidePath?: string
  readonly resolveTurn?: (session: unknown) => number | undefined
}

export function createVisualizerTools(options?: CreateVisualizerToolsOptions) {
  let cachedSectionsPromise: Promise<Map<string, string>> | undefined
  const guideReadSessions = new WeakSet<object>()

  const getSections = async (): Promise<Map<string, string>> => {
    if (!cachedSectionsPromise) {
      cachedSectionsPromise = loadGuideSections(options?.guidePath).catch((err) => {
        cachedSectionsPromise = undefined
        throw err
      })
    }
    return cachedSectionsPromise
  }

  const readMeTool = defineTool({
    name: 'visualizer_read_me',
    description:
      'Load visual design rules before calling `render_widget`. Call this tool whenever you need to render a diagram, flowchart, architecture diagram, interactive widget, UI mockup, Chart.js/D3 chart, or SVG illustration. Pass all applicable modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), follow all palette, SVG, and responsive layout rules from the guide, then call `render_widget` with a pure visual HTML/SVG fragment and keep explanatory prose in your normal assistant response.',
    parameters: {
      modules: {
        type: 'array',
        required: true,
        description:
          'Non-empty list of guideline modules to load: `diagram`, `mockup`, `interactive`, `chart`, or `art`.',
        items: {
          type: 'string',
          enum: VISUALIZER_MODULES,
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          modules: {
            type: 'array',
            required: true,
            items: { type: 'string' },
          },
          sections: {
            type: 'array',
            required: true,
            items: { type: 'string' },
          },
          guide: {
            type: 'string',
            required: true,
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: value.guide }],
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      exec.signal?.throwIfAborted?.()
      const rawModules = args.modules
      if (!Array.isArray(rawModules) || rawModules.length === 0) {
        throw new ToolArgsError(['modules must be a non-empty array'])
      }
      const modules: VisualizerModule[] = []
      const seenModules = new Set<VisualizerModule>()
      for (const entry of rawModules) {
        if (!isVisualizerModule(entry)) {
          throw new ToolArgsError([
            `invalid module ${JSON.stringify(entry)}; expected one of: ${VISUALIZER_MODULES.join(', ')}`,
          ])
        }
        if (!seenModules.has(entry)) {
          seenModules.add(entry)
          modules.push(entry)
        }
      }

      const sections = await getSections()
      exec.signal?.throwIfAborted?.()
      const { sectionNames, guide } = buildVisualizerGuide(sections, modules)
      const session = (exec.agent as { readonly session?: SessionLike } | undefined)?.session
      if (session) {
        guideReadSessions.add(session)
      }
      return {
        modules,
        sections: sectionNames,
        guide,
      }
    },
  })

  const renderWidgetTool = defineTool({
    name: 'render_widget',
    description:
      'Render an interactive HTML/SVG/Chart.js/D3 visual widget inline in the conversation UI. Always call `visualizer_read_me` first so your markup uses the exact CSS variables, theme-aware palette, SVG setup, and responsive layout rules. Pass raw HTML/SVG fragment (plus inline `<style>` / `<script>` tags if needed) inside `widget_code`, without markdown code fences or `<!DOCTYPE>` wrappers; write all narrative explanations in regular reply text.',
    parameters: {
      title: {
        type: 'string',
        required: true,
        description: 'Concise title describing the widget content (for accessibility and frame labeling).',
      },
      widget_code: {
        type: 'string',
        required: true,
        description:
          'Pure HTML or `<svg>...</svg>` fragment mounted inside `<div id="root"></div>`. No markdown fences.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          ok: {
            type: 'boolean',
            required: true,
          },
          title: {
            type: 'string',
            required: true,
          },
        },
      },
      render: (_args, value) => [{ type: 'text', text: `Rendered widget: ${value.title}` }],
    },
    async execute(args, exec) {
      exec.signal?.throwIfAborted?.()
      if (typeof args.title !== 'string' || args.title.trim().length === 0) {
        throw new ToolArgsError(['title must be a non-empty string'])
      }
      if (typeof args.widget_code !== 'string' || args.widget_code.trim().length === 0) {
        throw new ToolArgsError(['widget_code must be a non-empty HTML/SVG fragment'])
      }
      const title = args.title.trim()
      const session = (exec.agent as { readonly session?: SessionLike } | undefined)?.session
      if (session) {
        if (!guideReadSessions.has(session)) {
          if (!hasSuccessfulGuideRead(session)) {
            throw new ToolArgsError([
              'Call `visualizer_read_me` with all applicable modules before calling `render_widget`.',
            ])
          }
          guideReadSessions.add(session)
        }
        const turn = options?.resolveTurn?.(session) ?? resolveTurnFromSession(session)
        const cwd = resolveSessionCwd(session)
        const payload: VisualizerWidgetRecord = {
          id: randomUUID(),
          ...(turn !== undefined ? { turn } : {}),
          ...(typeof exec.callId === 'string' && exec.callId.length > 0 ? { callId: exec.callId } : {}),
          title,
          widget_code: args.widget_code,
          ...(cwd !== undefined ? { cwd } : {}),
        }
        appendWidgetRecord(session, payload)
      }
      return {
        ok: true,
        title,
      }
    },
  })

  return [readMeTool, renderWidgetTool] as const
}

export function apply(ctx: Context): void {
  registerVisualizerSkillProvider(ctx)
  const tools = createVisualizerTools({
    resolveTurn: (session) => resolveTurnFromContext(ctx, session),
  })
  for (const tool of tools) {
    ctx.tools.register(tool)
  }
}

export { PLUGIN_WIDGET_EVENT_TYPE, isVisualizerWidgetRecord, type VisualizerWidgetRecord } from './widget-record.js'
export {
  VISUALIZER_MODULES,
  buildVisualizerGuide,
  isVisualizerModule,
  loadGuideSections,
  parseGuideSections,
  resolveSectionNames,
  type VisualizerModule,
} from './guide.js'
