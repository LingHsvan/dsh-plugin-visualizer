import * as React from 'react'
import type { ClientLocaleService, TurnTailViewProps } from '../types/client.js'
import { useVisualizerTranslator } from './locales.js'
import { VISUALIZER_CONVERSATION_KIND, widgetsForTurn } from './turn-widgets.js'
import { WidgetSandbox } from './WidgetSandbox.js'

export interface VisualizerTurnTailInjected {
  readonly home?: string | undefined
  readonly localeService?: ClientLocaleService | undefined
  readonly sendPrompt?: ((prompt: string) => Promise<void>) | undefined
}

export type VisualizerTurnTailProps = TurnTailViewProps & VisualizerTurnTailInjected

export function VisualizerTurnTail(props: VisualizerTurnTailProps): React.JSX.Element | null {
  const { turn, sessionId, useSessions, home, localeService, sendPrompt } = props
  const t = useVisualizerTranslator(localeService)
  const storeCwd = typeof useSessions === 'function'
    ? useSessions((state) => (sessionId ? state.byId[sessionId]?.cwd : undefined))
    : undefined

  const widgets = widgetsForTurn(turn.data.get(VISUALIZER_CONVERSATION_KIND))
  if (widgets.length === 0) {
    return null
  }

  return (
    <div className="dsh-visualizer-turn-tail" data-slot="dsh-plugin-visualizer-turn-tail">
      {widgets.map((widget) => (
        <WidgetSandbox
          key={widget.id}
          widgetId={widget.id}
          title={widget.title}
          widgetCode={widget.widget_code}
          phase="result"
          cwd={widget.cwd ?? storeCwd}
          home={home}
          sendPrompt={sendPrompt}
          fallbackTitle={t('widget.defaultTitle')}
          fallbackError={t('widget.error')}
        />
      ))}
    </div>
  )
}
