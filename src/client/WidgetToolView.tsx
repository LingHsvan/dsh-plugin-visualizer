import * as React from 'react'
import type { ToolCallViewProps } from '../types/client.js'
import {
  MAX_WIDGET_HEIGHT,
  MIN_WIDGET_HEIGHT,
  buildWidgetSrcdoc,
} from './widget-html.js'
import { fetchLocalWorkspaceImages } from './widget-images.js'
import {
  parseSettledWidget,
  sanitizeStreamingMarkup,
} from './widget-stream.js'
import {
  readHostWidgetTheme,
  subscribeHostWidgetTheme,
} from './widget-theme.js'

export interface WidgetToolViewInjected {
  readonly sendPrompt?: (prompt: string) => Promise<void>
}

export type WidgetToolViewProps = ToolCallViewProps & WidgetToolViewInjected

function extractErrorText(props: WidgetToolViewProps): string {
  if (props.phase !== 'result') return ''
  if (props.block.error?.reason) return props.block.error.reason
  for (const item of props.block.content) {
    if (item && item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
      return item.text.trim()
    }
  }
  return '渲染可视化组件失败'
}

export function WidgetToolView(props: WidgetToolViewProps): React.JSX.Element {
  const { callId, phase, cwd, home, sessionId, useSessions, sendPrompt } = props

  // Observe streamed arguments directly during render so PartialArguments stays subscribed.
  const argTitle = props.block.args.text('title')
  const argWidgetCode = props.block.args.text('widget_code')

  let fallbackTitle: string | undefined
  let fallbackWidgetCode: string | undefined
  if (props.phase === 'result' && argWidgetCode === undefined && props.block.call?.argsRaw) {
    try {
      const parsed = JSON.parse(props.block.call.argsRaw) as Record<string, unknown>
      if (typeof parsed.title === 'string') fallbackTitle = parsed.title
      if (typeof parsed.widget_code === 'string') fallbackWidgetCode = parsed.widget_code
    } catch {
      // Ignore malformed truncated arguments.
    }
  }

  const storeCwd = typeof useSessions === 'function'
    ? useSessions((state) => (sessionId ? state.byId[sessionId]?.cwd : undefined))
    : undefined
  const effectiveCwd = cwd ?? storeCwd

  const widgetTitle = (argTitle ?? fallbackTitle ?? '').trim() || '内联可视化组件'
  const widgetCode = argWidgetCode ?? fallbackWidgetCode ?? ''

  const frameId = React.useMemo(
    () => `dsh-viz-${callId}-${Math.random().toString(36).slice(2, 8)}`,
    [callId],
  )

  const initialSrcdoc = React.useMemo(
    () =>
      buildWidgetSrcdoc({
        frameId,
        initialTheme: readHostWidgetTheme(),
      }),
    [frameId],
  )

  const [height, setHeight] = React.useState<number>(MIN_WIDGET_HEIGHT)
  const [iframeReady, setIframeReady] = React.useState<boolean>(false)

  const iframeRef = React.useRef<HTMLIFrameElement | null>(null)
  const readyRef = React.useRef<boolean>(false)
  const lastStreamSentRef = React.useRef<string>('')
  const settledCodeSentRef = React.useRef<string | null>(null)

  const latestPhaseRef = React.useRef(phase)
  const latestWidgetCodeRef = React.useRef(widgetCode)
  const sendPromptRef = React.useRef(sendPrompt)

  latestPhaseRef.current = phase
  latestWidgetCodeRef.current = widgetCode
  sendPromptRef.current = sendPrompt

  const postToIframe = React.useCallback((message: unknown, transfer?: Transferable[]) => {
    const win = iframeRef.current?.contentWindow
    if (!win) return
    if (transfer && transfer.length > 0) {
      win.postMessage(message, '*', transfer)
    } else {
      win.postMessage(message, '*')
    }
  }, [])

  // Handle iframe lifecycle messages, theme changes, resize updates, and sendPrompt bridge.
  React.useEffect(() => {
    readyRef.current = false
    setIframeReady(false)
    lastStreamSentRef.current = ''
    settledCodeSentRef.current = null

    const onMessage = (event: MessageEvent) => {
      const targetWindow = iframeRef.current?.contentWindow
      if (!targetWindow || event.source !== targetWindow) return
      const data = event.data as Record<string, unknown> | null
      if (!data || typeof data !== 'object') return
      if (data.frameId !== frameId) return

      if (data.type === 'widget:ready') {
        readyRef.current = true
        setIframeReady(true)

        const currentTheme = readHostWidgetTheme()
        postToIframe({ type: 'widget:theme', frameId, ...currentTheme })

        const currentPhase = latestPhaseRef.current
        const currentCode = latestWidgetCodeRef.current

        if (currentPhase === 'preparing') {
          const sanitized = sanitizeStreamingMarkup(currentCode)
          lastStreamSentRef.current = sanitized
          if (sanitized.length > 0) {
            postToIframe({
              type: 'widget:render',
              frameId,
              mode: 'stream',
              markup: sanitized,
            })
          }
        } else if (currentCode.trim().length > 0) {
          settledCodeSentRef.current = currentCode
          const settled = parseSettledWidget(currentCode)
          postToIframe({
            type: 'widget:render',
            frameId,
            mode: 'final',
            markup: settled.markup,
            externalScripts: settled.externalScripts,
            inlineScripts: settled.inlineScripts,
          })
        }
        return
      }

      if (data.type === 'widget:resize') {
        const rawHeight = Number(data.height)
        if (!Number.isFinite(rawHeight)) return
        const clamped = Math.min(
          MAX_WIDGET_HEIGHT,
          Math.max(MIN_WIDGET_HEIGHT, Math.ceil(rawHeight)),
        )
        setHeight((prev) => (prev === clamped ? prev : clamped))
        return
      }

      if (data.type === 'widget:sendPrompt') {
        const rawPrompt = data.prompt
        if (typeof rawPrompt !== 'string') return
        const trimmed = rawPrompt.trim()
        if (!trimmed) return
        const dispatch = sendPromptRef.current
        if (!dispatch) return
        void dispatch(trimmed).catch((err) => {
          console.error('[dsh-plugin-visualizer] window.sendPrompt failed:', err)
        })
      }
    }

    window.addEventListener('message', onMessage)
    const unsubscribeTheme = subscribeHostWidgetTheme((snapshot) => {
      if (!readyRef.current) return
      postToIframe({ type: 'widget:theme', frameId, ...snapshot })
    })

    return () => {
      window.removeEventListener('message', onMessage)
      unsubscribeTheme()
      if (readyRef.current) {
        postToIframe({ type: 'widget:revoke-assets', frameId })
      }
      readyRef.current = false
    }
  }, [frameId, postToIframe])

  // Drive incremental streaming updates (`preparing`) and one-shot settled render (`start` / `result`).
  React.useEffect(() => {
    if (!iframeReady || !readyRef.current) return

    if (phase === 'preparing') {
      if (settledCodeSentRef.current !== null) return
      const sanitized = sanitizeStreamingMarkup(widgetCode)
      if (sanitized === lastStreamSentRef.current) return
      lastStreamSentRef.current = sanitized
      postToIframe({
        type: 'widget:render',
        frameId,
        mode: 'stream',
        markup: sanitized,
      })
      return
    }

    if (!widgetCode.trim()) return
    if (settledCodeSentRef.current === widgetCode) return
    settledCodeSentRef.current = widgetCode
    lastStreamSentRef.current = ''

    const settled = parseSettledWidget(widgetCode)
    postToIframe({
      type: 'widget:render',
      frameId,
      mode: 'final',
      markup: settled.markup,
      externalScripts: settled.externalScripts,
      inlineScripts: settled.inlineScripts,
    })
  }, [frameId, iframeReady, phase, postToIframe, widgetCode])

  // Proxy local workspace images referenced in settled markup via authenticated parent `/api/file`.
  React.useEffect(() => {
    if (!iframeReady || !readyRef.current) return
    if (phase === 'preparing') return
    if (!widgetCode.trim()) return

    const { markup } = parseSettledWidget(widgetCode)
    if (!markup) return

    const controller = new AbortController()
    void fetchLocalWorkspaceImages(markup, {
      cwd: effectiveCwd,
      home,
      signal: controller.signal,
      onAssetLoaded: (asset) => {
        if (controller.signal.aborted || !readyRef.current) return
        postToIframe(
          {
            type: 'widget:asset-blob',
            frameId,
            rawPath: asset.rawPath,
            buffer: asset.buffer,
            mimeType: asset.mimeType,
          },
          [asset.buffer],
        )
      },
    })

    return () => {
      controller.abort()
    }
  }, [effectiveCwd, frameId, home, iframeReady, phase, postToIframe, widgetCode])

  if (props.phase === 'result' && props.block.isError && !widgetCode.trim()) {
    return (
      <div className="dsh-visualizer-widget-shell">
        <div className="dsh-visualizer-widget-error">{extractErrorText(props)}</div>
      </div>
    )
  }

  return (
    <div className="dsh-visualizer-widget-shell">
      <iframe
        key={frameId}
        ref={iframeRef}
        title={widgetTitle}
        className="dsh-visualizer-widget-frame"
        sandbox="allow-scripts"
        srcDoc={initialSrcdoc}
        scrolling="no"
        style={{ height: `${height}px` }}
      />
    </div>
  )
}
