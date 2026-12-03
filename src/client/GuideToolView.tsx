import * as React from 'react'
import { DisclosureRow, IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ClientLocaleService, ToolCallViewProps } from '../types/client.js'
import { useVisualizerTranslator } from './locales.js'

export interface GuideToolViewInjected {
  readonly localeService?: ClientLocaleService | undefined
}

export type GuideToolViewProps = ToolCallViewProps & GuideToolViewInjected

function extractModuleList(props: GuideToolViewProps): string[] {
  const fromArgs = props.block.args.value('modules')
  let candidate: unknown = fromArgs
  if (candidate === undefined && props.phase === 'result' && props.block.call?.argsRaw) {
    try {
      const parsed = JSON.parse(props.block.call.argsRaw) as Record<string, unknown>
      candidate = parsed.modules
    } catch {
      candidate = undefined
    }
  }
  if (!Array.isArray(candidate)) return []
  return candidate.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
}

function extractResultText(props: GuideToolViewProps, fallbackError: string): string {
  if (props.phase !== 'result') return ''
  const parts: string[] = []
  for (const item of props.block.content) {
    if (item && item.type === 'text' && typeof item.text === 'string') {
      parts.push(item.text)
    }
  }
  const joined = parts.join('\n').trim()
  if (joined) return joined
  if (props.block.isError) {
    return props.block.error?.reason ?? fallbackError
  }
  return ''
}

export function GuideToolView(props: GuideToolViewProps): React.JSX.Element {
  const { expanded, toggle } = props.useDisclosure()
  const t = useVisualizerTranslator(props.localeService)
  const modules = extractModuleList(props)
  const guideText = extractResultText(props, t('guide.error'))

  const isRunning = props.phase === 'preparing' || props.phase === 'start'
  const isError = props.phase === 'result' && props.block.isError

  const title = isRunning
    ? t('guide.preparing')
    : isError
      ? t('guide.error')
      : t('guide.done')

  const moduleTags = modules.length > 0 ? (
    <span className="dsh-visualizer-guide-tags">
      {modules.map((mod) => (
        <span key={mod} className="dsh-visualizer-guide-tag">
          {mod}
        </span>
      ))}
    </span>
  ) : null

  return (
    <DisclosureRow
      icon={<IconLayersOutlineRegular size={16} />}
      title={title}
      open={expanded}
      expandable={guideText.length > 0}
      onToggle={toggle}
      running={isRunning}
      expandOnRowClick={true}
      keepContentWhenOpen={true}
      collapsedContent={moduleTags}
    >
      {guideText.length > 0 ? (
        <div className="dsh-visualizer-guide-body">
          <pre className="dsh-visualizer-guide-pre">{guideText}</pre>
        </div>
      ) : null}
    </DisclosureRow>
  )
}
