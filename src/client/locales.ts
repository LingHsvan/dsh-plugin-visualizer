import * as React from 'react'
import type { ClientLocaleDict, ClientLocaleService } from '../types/client.js'

export const VISUALIZER_LOCALE_NS = 'visualizer'

export type VisualizerLocaleKey =
  | 'guide.preparing'
  | 'guide.done'
  | 'guide.error'
  | 'widget.defaultTitle'
  | 'widget.preparing'
  | 'widget.done'
  | 'widget.stopped'
  | 'widget.error'

export type VisualizerTranslator = (key: VisualizerLocaleKey) => string

const EN_DICT: Record<VisualizerLocaleKey, string> = {
  'guide.preparing': 'Reading visualization guide...',
  'guide.done': 'Read visualization guide',
  'guide.error': 'Failed to read visualization guide',
  'widget.defaultTitle': 'Inline visualization widget',
  'widget.preparing': 'Generating visualization',
  'widget.done': 'Generated visualization',
  'widget.stopped': 'Stopped visualization generation',
  'widget.error': 'Failed to generate visualization',
}

const ZH_DICT: Record<VisualizerLocaleKey, string> = {
  'guide.preparing': '读取可视化指南中...',
  'guide.done': '已读取可视化指南',
  'guide.error': '读取可视化指南失败',
  'widget.defaultTitle': '内联可视化组件',
  'widget.preparing': '正在生成可视化组件',
  'widget.done': '已生成可视化组件',
  'widget.stopped': '已停止生成可视化组件',
  'widget.error': '生成可视化组件失败',
}

export const VISUALIZER_LOCALE_DICTS: Readonly<Record<'en' | 'zh', ClientLocaleDict>> = {
  en: EN_DICT,
  zh: ZH_DICT,
}

function detectLocaleTag(localeService?: ClientLocaleService): 'en' | 'zh' {
  const active = localeService?.getSnapshot?.()?.active?.toLowerCase()
  if (active) {
    return active.startsWith('zh') ? 'zh' : 'en'
  }
  const docLang =
    typeof document !== 'undefined' ? document.documentElement?.lang?.toLowerCase() : undefined
  if (docLang) {
    return docLang.startsWith('zh') ? 'zh' : 'en'
  }
  const navLang =
    typeof navigator !== 'undefined' ? navigator.language?.toLowerCase() : undefined
  if (navLang) {
    return navLang.startsWith('zh') ? 'zh' : 'en'
  }
  return 'zh'
}

export function translateVisualizer(
  key: VisualizerLocaleKey,
  localeService?: ClientLocaleService,
): string {
  const tag = detectLocaleTag(localeService)
  return tag === 'en' ? EN_DICT[key] : ZH_DICT[key]
}

export function useVisualizerTranslator(localeService?: ClientLocaleService): VisualizerTranslator {
  const [revision, setRevision] = React.useState(0)

  React.useEffect(() => {
    if (!localeService || typeof localeService.subscribe !== 'function') return
    return localeService.subscribe(() => {
      setRevision((prev) => prev + 1)
    })
  }, [localeService])

  // `localeService.bind(ns)` returns a stable per-namespace function, so cache it by
  // service identity instead of re-binding on every `t(key)` call.
  const bound = React.useMemo(
    () =>
      localeService && typeof localeService.bind === 'function'
        ? localeService.bind(VISUALIZER_LOCALE_NS)
        : undefined,
    [localeService],
  )

  return React.useCallback(
    (key: VisualizerLocaleKey) => {
      // `revision` participates in the deps so the returned `t` identity changes on
      // language/dictionary updates, refreshing downstream memo/effect consumers.
      void revision
      if (bound) {
        const resolved = bound(key)
        if (resolved && resolved !== key) return resolved
      }
      return translateVisualizer(key, localeService)
    },
    [bound, localeService, revision],
  )
}
