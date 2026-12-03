import * as React from 'react'
import type { ChatNodeViewProps, ClientLocaleService } from '../types/client.js'
import { isVisualizerWidgetRecord } from '../widget-record.js'
import { useVisualizerTranslator } from './locales.js'
import { WidgetSandbox } from './WidgetSandbox.js'

export interface VisualizerChatNodeInjected {
  readonly visualizerHome?: string | undefined
  readonly visualizerLocale?: ClientLocaleService | undefined
  readonly visualizerSendPrompt?: ((prompt: string) => Promise<void>) | undefined
}

export type VisualizerChatNodeProps = ChatNodeViewProps & VisualizerChatNodeInjected

export function VisualizerChatNode(props: VisualizerChatNodeProps): React.JSX.Element | null {
  const { sessionId, useSessions, visualizerHome, visualizerLocale, visualizerSendPrompt } = props
  const t = useVisualizerTranslator(visualizerLocale)
  const storeCwd = typeof useSessions === 'function'
    ? useSessions((state) => (sessionId ? state.byId[sessionId]?.cwd : undefined))
    : undefined
  const record = props.node?.data

  if (!isVisualizerWidgetRecord(record)) {
    return null
  }

  return (
    <div className="dsh-visualizer-chat-node">
      <WidgetSandbox
        widgetId={record.id}
        title={record.title}
        widgetCode={record.widget_code}
        phase="result"
        cwd={record.cwd ?? props.cwd ?? storeCwd}
        home={visualizerHome}
        sendPrompt={visualizerSendPrompt}
        fallbackTitle={t('widget.defaultTitle')}
        fallbackError={t('widget.error')}
      />
    </div>
  )
}
