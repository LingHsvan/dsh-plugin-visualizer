import * as React from 'react'
import { DisclosureRow, IconEyeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ClientLocaleService, ToolCallViewProps } from '../types/client.js'
import { useVisualizerTranslator } from './locales.js'

export interface WidgetToolViewInjected {
  readonly localeService?: ClientLocaleService | undefined
}

export type WidgetToolViewProps = ToolCallViewProps & WidgetToolViewInjected

function extractWidgetTitle(props: WidgetToolViewProps): string {
  // Observe streamed `title` directly during render so PartialArguments stays subscribed.
  const argTitle = props.block.args.text('title')
  if (typeof argTitle === 'string' && argTitle.trim().length > 0) {
    return argTitle.trim()
  }

  const raw =
    props.phase === 'result'
      ? props.block.call?.argsRaw
      : props.phase === 'start'
        ? props.block.argsRaw
        : undefined
  if (typeof raw === 'string' && raw.length > 0) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      if (typeof parsed.title === 'string' && parsed.title.trim().length > 0) {
        return parsed.title.trim()
      }
    } catch {
      // Ignore malformed / truncated arguments while streaming.
    }
  }
  return ''
}

function extractFailureDetails(props: WidgetToolViewProps): string {
  if (props.phase !== 'result') return ''
  const isStopped = props.block.error?.code === 'interrupted'
  if (!props.block.isError && !isStopped) return ''

  if (typeof props.block.error?.reason === 'string' && props.block.error.reason.trim().length > 0) {
    return props.block.error.reason.trim()
  }
  const textParts: string[] = []
  for (const item of props.block.content) {
    if (item && item.type === 'text' && typeof item.text === 'string' && item.text.trim().length > 0) {
      textParts.push(item.text.trim())
    }
  }
  if (textParts.length > 0) {
    return textParts.join('\n')
  }
  if (props.block.error) {
    return `${props.block.error.name}: ${props.block.error.code}`
  }
  return ''
}

export function WidgetToolView(props: WidgetToolViewProps): React.JSX.Element {
  const { expanded, toggle } = props.useDisclosure()
  const t = useVisualizerTranslator(props.localeService)
  const widgetTitle = extractWidgetTitle(props)
  const failureDetails = extractFailureDetails(props)

  const isRunning = props.phase === 'preparing' || props.phase === 'start'
  const isStopped = props.phase === 'result' && props.block.error?.code === 'interrupted'
  const isError = props.phase === 'result' && props.block.isError && !isStopped

  const statusTitle = isRunning
    ? t('widget.preparing')
    : isStopped
      ? t('widget.stopped')
      : isError
        ? t('widget.error')
        : t('widget.done')

  const expandable = failureDetails.length > 0
  const collapsedTitle = widgetTitle ? (
    <span className="dsh-visualizer-widget-title-tag">{widgetTitle}</span>
  ) : null

  return (
    <DisclosureRow
      icon={<IconEyeOutlineRegular size={16} />}
      title={statusTitle}
      open={expanded && expandable}
      expandable={expandable}
      onToggle={toggle}
      running={isRunning}
      expandOnRowClick={expandable}
      keepContentWhenOpen={true}
      collapsedContent={collapsedTitle}
    >
      {expandable ? (
        <div className="dsh-visualizer-guide-body">
          <pre className="dsh-visualizer-guide-pre">{failureDetails}</pre>
        </div>
      ) : null}
    </DisclosureRow>
  )
}
