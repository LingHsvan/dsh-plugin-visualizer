import type {
  ClientConversationService,
  ClientLocaleService,
  ClientPluginContext,
  ClientRemoteService,
} from '../types/client.js'
import { GuideToolView } from './GuideToolView.js'
import { VISUALIZER_LOCALE_DICTS, VISUALIZER_LOCALE_NS } from './locales.js'
import { mountPluginStyles } from './styles.js'
import { visualizerDefinition } from './turn-widgets.js'
import { VisualizerTurnTail } from './VisualizerTurnTail.js'
import { WidgetToolView } from './WidgetToolView.js'

export const name = 'dsh-plugin-visualizer'
export const inject = ['slots', 'sessions', 'uiConversation'] as const

function createPromptSender(
  ctx: ClientPluginContext,
  sessionId: string,
): (prompt: string) => Promise<void> {
  return async (prompt: string) => {
    const scoped = ctx.sessions.scope(sessionId)
    const conversation = scoped?.get('conversation') as ClientConversationService | undefined
    if (!conversation || typeof conversation.send !== 'function') {
      throw new Error(`Conversation service unavailable for session ${sessionId}`)
    }
    await conversation.send(prompt)
  }
}

function resolveOptionalHome(ctx: ClientPluginContext): string | undefined {
  const remote = ctx.get?.('remote') as ClientRemoteService | undefined
  const home = remote?.$host?.home
  return typeof home === 'string' && home.length > 0 ? home : undefined
}

function resolveOptionalLocale(ctx: ClientPluginContext): ClientLocaleService | undefined {
  return ctx.get?.('locale') as ClientLocaleService | undefined
}

export function apply(ctx: ClientPluginContext): void {
  ctx.effect(() => mountPluginStyles(), 'dsh-plugin-visualizer: styles')

  const initialLocale = resolveOptionalLocale(ctx)
  if (initialLocale && typeof initialLocale.register === 'function') {
    ctx.effect(
      () => initialLocale.register?.(VISUALIZER_LOCALE_NS, VISUALIZER_LOCALE_DICTS),
      'dsh-plugin-visualizer: locales',
    )
  }

  ctx.effect(() => {
    const dispose = ctx.uiConversation.events.register(visualizerDefinition)
    return typeof dispose === 'function' ? dispose : undefined
  }, 'dsh-plugin-visualizer: conversation events')

  ctx.slots.inject('conversation.chat.turnTail', function* () {
    yield ctx.slots.register(
      {
        name: 'conversation.chat.turnTail',
        id: name,
        order: -10,
        inject: (sessionId) => ({
          sendPrompt: createPromptSender(ctx, sessionId),
          home: resolveOptionalHome(ctx),
          localeService: resolveOptionalLocale(ctx),
        }),
      },
      VisualizerTurnTail,
    )
  })

  ctx.slots.inject('tool.call.toolview', function* () {
    yield ctx.slots.register(
      {
        name: 'tool.call.toolview',
        key: 'visualizer_read_me',
        inject: () => ({
          localeService: resolveOptionalLocale(ctx),
        }),
      },
      GuideToolView,
    )

    yield ctx.slots.register(
      {
        name: 'tool.call.toolview',
        key: 'render_widget',
        inject: () => ({
          localeService: resolveOptionalLocale(ctx),
        }),
      },
      WidgetToolView,
    )
  })
}
