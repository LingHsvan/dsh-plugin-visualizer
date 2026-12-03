export interface ExternalScriptDescriptor {
  readonly kind: 'external'
  readonly src: string
  readonly attrs: Readonly<Record<string, string>>
}

export interface InlineScriptDescriptor {
  readonly kind: 'inline'
  readonly code: string
  readonly isModule: boolean
}

export interface SettledWidgetPayload {
  readonly markup: string
  readonly externalScripts: readonly ExternalScriptDescriptor[]
  readonly inlineScripts: readonly InlineScriptDescriptor[]
}

const STREAM_OPEN_FENCE_RE = /^\s*```(?:html|htm|svg|xml)?[ \t]*\r?\n?/i
const STREAM_CLOSE_FENCE_RE = /\r?\n?```\s*$/
const OUTER_WRAPPER_TAGS_RE = /<!DOCTYPE\b[^>]*>|<\/?(?:html|head|body)\b[^>]*>/gi
const DOCUMENT_META_TAGS_RE = /<meta\b[^>]*>|<title\b[^>]*>[\s\S]*?<\/title\s*>/gi
const COMPLETE_SCRIPT_RE = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi
const TRAILING_UNCLOSED_SCRIPT_RE = /<script\b[\s\S]*$/i
const TRAILING_UNCLOSED_STYLE_RE = /<style\b(?![\s\S]*<\/style\s*>)[\s\S]*$/i
const TRAILING_UNCLOSED_COMMENT_RE = /<!--(?![\s\S]*-->)[\s\S]*$/
const TRAILING_INCOMPLETE_TAG_RE = /<[^>]*$/

const SCRIPT_ATTR_RE = /([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

const EXECUTABLE_JS_TYPES = new Set([
  '',
  'text/javascript',
  'application/javascript',
  'text/ecmascript',
  'application/ecmascript',
  'module',
])

function stripDocumentWrappers(raw: string, isSettled: boolean): string {
  let text = raw.replace(STREAM_OPEN_FENCE_RE, '')
  if (isSettled) {
    text = text.replace(STREAM_CLOSE_FENCE_RE, '')
  } else if (/\r?\n```\s*$/.test(text)) {
    text = text.replace(STREAM_CLOSE_FENCE_RE, '')
  }
  text = text.replace(OUTER_WRAPPER_TAGS_RE, '')
  text = text.replace(DOCUMENT_META_TAGS_RE, '')
  return text
}

/**
 * Sanitize partial HTML/SVG arriving while `render_widget` arguments stream:
 * strips all `<script>` blocks (complete or unclosed), unclosed `<style>`/`<!--`
 * prefixes, and any incomplete trailing `<tag...` fragment before DOM morphing.
 */
export function sanitizeStreamingMarkup(rawWidgetCode: string): string {
  if (!rawWidgetCode) return ''
  let clean = stripDocumentWrappers(rawWidgetCode, false)
  clean = clean.replace(COMPLETE_SCRIPT_RE, '')
  clean = clean.replace(TRAILING_UNCLOSED_SCRIPT_RE, '')
  clean = clean.replace(TRAILING_UNCLOSED_STYLE_RE, '')
  clean = clean.replace(TRAILING_UNCLOSED_COMMENT_RE, '')
  clean = clean.replace(TRAILING_INCOMPLETE_TAG_RE, '')
  return clean
}

function parseAttributes(rawAttrs: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  SCRIPT_ATTR_RE.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = SCRIPT_ATTR_RE.exec(rawAttrs)) !== null) {
    const key = match[1]?.toLowerCase()
    if (!key) continue
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[key] = val
  }
  return attrs
}

/**
 * Split settled widget markup into inert DOM/SVG/style markup plus ordered
 * external CDN `<script src>` descriptors and sequential inline `<script>` descriptors.
 * Non-executable data scripts (e.g. `type="application/json"`) stay in `markup`.
 */
export function parseSettledWidget(rawWidgetCode: string): SettledWidgetPayload {
  const unwrapped = stripDocumentWrappers(rawWidgetCode, true)
  const externalScripts: ExternalScriptDescriptor[] = []
  const inlineScripts: InlineScriptDescriptor[] = []

  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi
  const markupParts: string[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = scriptRe.exec(unwrapped)) !== null) {
    markupParts.push(unwrapped.slice(lastIndex, match.index))
    lastIndex = match.index + match[0].length

    const rawAttrs = match[1] ?? ''
    const innerCode = match[2] ?? ''
    const attrs = parseAttributes(rawAttrs)
    const normalizedType = (attrs.type ?? '').trim().toLowerCase().split(';')[0]?.trim() ?? ''

    if (!EXECUTABLE_JS_TYPES.has(normalizedType)) {
      // Preserve non-JS data blocks (`application/json`, `importmap`, etc.) inside `#root`.
      markupParts.push(match[0])
      continue
    }

    const src = attrs.src?.trim()
    if (src) {
      const forwardedAttrs: Record<string, string> = {}
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'src' || k === 'async' || k === 'defer') continue
        forwardedAttrs[k] = v
      }
      externalScripts.push({
        kind: 'external',
        src,
        attrs: forwardedAttrs,
      })
    } else if (innerCode.trim().length > 0) {
      inlineScripts.push({
        kind: 'inline',
        code: innerCode,
        isModule: normalizedType === 'module',
      })
    }
  }

  markupParts.push(unwrapped.slice(lastIndex))

  return {
    markup: markupParts.join('').trim(),
    externalScripts,
    inlineScripts,
  }
}
