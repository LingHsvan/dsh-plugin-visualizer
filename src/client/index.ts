import type { ClientConversationService, ClientPluginContext } from '../types/client.js'
import { GuideToolView } from './GuideToolView.js'
import { mountPluginStyles } from './styles.js'
import { WidgetToolView } from './WidgetToolView.js'

export const name = 'dsh-plugin-visualizer'
export const inject = ['slots', 'sessions'] as const

export function apply(ctx: ClientPluginContext): void {
  ctx.effect(() => mountPluginStyles())

  ctx.slots.inject('tool.call.toolview', function* () {
    yield ctx.slots.register(
      {
        name: 'tool.call.toolview',
        key: 'visualizer_read_me',
      },
      GuideToolView,
    )

    yield ctx.slots.register(
      {
        name: 'tool.call.toolview',
        key: 'render_widget',
        inject: (sessionId) => ({
          sendPrompt: async (prompt: string) => {
            const scoped = ctx.sessions.scope(sessionId)
            const conversation = scoped?.get('conversation') as ClientConversationService | undefined
            if (!conversation || typeof conversation.send !== 'function') {
              throw new Error(`Conversation service unavailable for session ${sessionId}`)
            }
            await conversation.send(prompt)
          },
        }),
      },
      WidgetToolView,
    )
  })
}
