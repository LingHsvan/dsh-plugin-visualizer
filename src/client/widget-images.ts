const NON_LOCAL_URL_RE = /^(?:https?:|data:|blob:|about:|javascript:|mailto:|\/\/|#)/i
const WINDOWS_DRIVE_ABS_RE = /^[A-Za-z]:[\\/]/
const WINDOWS_UNC_ABS_RE = /^\\\\[^\\]/

const TAG_IMAGE_REF_RE =
  /(?:<(img)\b([^>]*)>|<(image)\b([^>]*)>)/gi
const ATTR_RE =
  /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g

function stripNonDomBlocks(markup: string): string {
  return markup
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
}

export function isLocalAssetRef(rawRef: string): boolean {
  const trimmed = rawRef.trim()
  if (!trimmed) return false
  if (/^file:\/\//i.test(trimmed)) return true
  return !NON_LOCAL_URL_RE.test(trimmed)
}

/**
 * Scan raw `<img src="...">` and SVG `<image href="..." / xlink:href="...">` local
 * path references in markup while ignoring `http(s):`, `data:`, `blob:`, and `#fragment`.
 */
export function scanLocalImageRefs(markup: string): string[] {
  if (!markup) return []
  const cleaned = stripNonDomBlocks(markup)
  const seen = new Set<string>()
  const refs: string[] = []

  TAG_IMAGE_REF_RE.lastIndex = 0
  let tagMatch: RegExpExecArray | null
  while ((tagMatch = TAG_IMAGE_REF_RE.exec(cleaned)) !== null) {
    const tagName = (tagMatch[1] ?? tagMatch[3] ?? '').toLowerCase()
    const rawAttrs = tagMatch[2] ?? tagMatch[4] ?? ''
    if (!rawAttrs) continue

    let primaryRef: string | undefined
    let xlinkRef: string | undefined

    ATTR_RE.lastIndex = 0
    let attrMatch: RegExpExecArray | null
    while ((attrMatch = ATTR_RE.exec(rawAttrs)) !== null) {
      const attrName = (attrMatch[1] ?? '').toLowerCase()
      const attrVal = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? ''
      if (tagName === 'img' && attrName === 'src') {
        primaryRef = attrVal
      } else if (tagName === 'image' && attrName === 'href') {
        primaryRef = attrVal
      } else if (tagName === 'image' && attrName === 'xlink:href') {
        xlinkRef = attrVal
      }
    }

    const candidate = primaryRef ?? xlinkRef
    if (!candidate) continue
    const trimmed = candidate.trim()
    if (!isLocalAssetRef(trimmed)) continue
    if (!seen.has(trimmed)) {
      seen.add(trimmed)
      refs.push(trimmed)
    }
  }

  return refs
}

function parseFileUrlToPath(fileUrl: string): string | null {
  try {
    const parsed = new URL(fileUrl)
    if (parsed.protocol !== 'file:') return null
    let pathname = decodeURIComponent(parsed.pathname)
    if (parsed.host && parsed.host !== 'localhost') {
      return `\\\\${parsed.host}${pathname.replace(/\//g, '\\')}`
    }
    if (/^\/[A-Za-z]:\//.test(pathname)) {
      pathname = pathname.slice(1)
    }
    return pathname
  } catch {
    return null
  }
}

function normalizePosixSegments(rawPath: string): string {
  const parts = rawPath.split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (stack.length > 0) stack.pop()
      continue
    }
    stack.push(part)
  }
  return '/' + stack.join('/')
}

function normalizeWindowsSegments(rawPath: string): string {
  const normalizedSlashes = rawPath.replace(/\//g, '\\')
  const uncMatch = /^(\\\\[^\\]+\\[^\\]+)(.*)$/.exec(normalizedSlashes)
  if (uncMatch) {
    const prefix = uncMatch[1]!
    const rest = (uncMatch[2] ?? '').split('\\')
    const stack: string[] = []
    for (const part of rest) {
      if (!part || part === '.') continue
      if (part === '..') {
        if (stack.length > 0) stack.pop()
        continue
      }
      stack.push(part)
    }
    return stack.length > 0 ? `${prefix}\\${stack.join('\\')}` : prefix
  }

  const driveMatch = /^([A-Za-z]:)(.*)$/.exec(normalizedSlashes)
  if (!driveMatch) return normalizedSlashes
  const drive = driveMatch[1]!
  const rest = (driveMatch[2] ?? '').split('\\')
  const stack: string[] = []
  for (const part of rest) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (stack.length > 0) stack.pop()
      continue
    }
    stack.push(part)
  }
  return `${drive}\\${stack.join('\\')}`
}

function isWindowsPath(pathStr: string): boolean {
  return WINDOWS_DRIVE_ABS_RE.test(pathStr) || WINDOWS_UNC_ABS_RE.test(pathStr)
}

function isAbsolutePath(pathStr: string): boolean {
  return isWindowsPath(pathStr) || pathStr.startsWith('/')
}

function joinAndNormalizeBasePath(baseDir: string, relativePath: string): string {
  if (isWindowsPath(baseDir)) {
    const trimmedBase = baseDir.replace(/[\\/]+$/, '')
    const trimmedRel = relativePath.replace(/^[\\/]+/, '')
    return normalizeWindowsSegments(`${trimmedBase}\\${trimmedRel}`)
  }
  const trimmedBase = baseDir.replace(/\/+$/, '') || '/'
  const trimmedRel = relativePath.replace(/^\/+/, '')
  return normalizePosixSegments(`${trimmedBase}/${trimmedRel}`)
}

/**
 * Resolve a local asset reference (`img[src]` or `image[href]`) into an absolute
 * filesystem path suitable for `/api/file?path=...`, using session `cwd` / `home` when relative.
 *
 * References or resolved paths containing a NUL byte are rejected outright so a
 * crafted `img src` cannot smuggle a truncated path past `/api/file?path=...`.
 */
export function resolveLocalAssetPath(rawRef: string, cwd?: string, home?: string): string | null {
  if (rawRef.includes('\0')) return null
  const resolved = resolveLocalAssetPathUnsafe(rawRef, cwd, home)
  if (!resolved || resolved.includes('\0')) return null
  return resolved
}

function resolveLocalAssetPathUnsafe(rawRef: string, cwd?: string, home?: string): string | null {
  let candidate = rawRef.trim()
  if (!isLocalAssetRef(candidate)) return null

  if (/^file:\/\//i.test(candidate)) {
    const parsed = parseFileUrlToPath(candidate)
    if (!parsed) return null
    candidate = parsed
  }

  // Drop URL fragment / query suffix if attached to a path reference.
  candidate = candidate.replace(/[?#].*$/, '')
  if (!candidate) return null

  if (candidate === '~' || candidate.startsWith('~/') || candidate.startsWith('~\\')) {
    if (!home) return null
    const rest = candidate.slice(2)
    return rest ? joinAndNormalizeBasePath(home, rest) : home
  }

  if (isAbsolutePath(candidate)) {
    return isWindowsPath(candidate)
      ? normalizeWindowsSegments(candidate)
      : normalizePosixSegments(candidate)
  }

  if (!cwd) return null
  return joinAndNormalizeBasePath(cwd, candidate)
}

export interface ProxiedImagePayload {
  readonly rawPath: string
  readonly absPath: string
  readonly buffer: ArrayBuffer
  readonly mimeType: string
}

/**
 * Image MIME types allowed to be proxied into the sandboxed widget iframe.
 *
 * `/api/file` performs no MIME-category filtering and serves text/unknown files as
 * `text/plain` / `text/html` / `application/octet-stream`, so every response must be
 * checked against this allowlist before its bytes are forwarded into the sandbox.
 */
export const ALLOWED_IMAGE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
])

/** Normalize a `Content-Type` / `blob.type` value (drop parameters, case, whitespace). */
function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
}

/** Return `true` only for MIME types on the image allowlist. */
export function isAllowedImageMimeType(mimeType: string): boolean {
  return ALLOWED_IMAGE_MIME_TYPES.has(normalizeMimeType(mimeType))
}

export async function fetchLocalWorkspaceImages(
  markup: string,
  options: {
    cwd?: string
    home?: string
    signal: AbortSignal
    onAssetLoaded: (asset: ProxiedImagePayload) => void
  },
): Promise<void> {
  const refs = scanLocalImageRefs(markup)
  if (refs.length === 0) return

  const baseUri = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/'

  await Promise.all(
    refs.map(async (rawPath) => {
      const absPath = resolveLocalAssetPath(rawPath, options.cwd, options.home)
      if (!absPath) return

      const apiUrl = new URL(`api/file?path=${encodeURIComponent(absPath)}`, baseUri).toString()
      try {
        const res = await fetch(apiUrl, { signal: options.signal })
        if (!res.ok || options.signal.aborted) return

        // Reject non-image responses before reading the body.
        const headerMime = res.headers.get('content-type')
        if (headerMime && !isAllowedImageMimeType(headerMime)) return

        const blob = await res.blob()
        if (options.signal.aborted) return

        const mimeType = normalizeMimeType(headerMime || blob.type || '')
        if (!isAllowedImageMimeType(mimeType)) return

        const buffer = await blob.arrayBuffer()
        if (options.signal.aborted) return
        options.onAssetLoaded({ rawPath, absPath, buffer, mimeType })
      } catch {
        // Ignore aborted or missing local files so the rest of the widget still renders.
      }
    }),
  )
}
