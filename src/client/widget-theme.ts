export type WidgetThemeVars = Record<
  | '--color-background-primary'
  | '--color-background-secondary'
  | '--color-background-tertiary'
  | '--color-text-primary'
  | '--color-text-secondary'
  | '--color-text-tertiary'
  | '--color-border-primary'
  | '--color-border-secondary'
  | '--color-border-tertiary',
  string
>

export interface WidgetThemeSnapshot {
  readonly isDark: boolean
  readonly vars: WidgetThemeVars
}

const DARK_ATTRIBUTE = 'data-ds-dark-theme'

const LIGHT_FALLBACK: WidgetThemeVars = {
  '--color-background-primary': '#ffffff',
  '--color-background-secondary': 'rgb(245, 246, 247)',
  '--color-background-tertiary': 'rgb(233, 236, 242)',
  '--color-text-primary': 'rgb(26, 28, 30)',
  '--color-text-secondary': 'rgb(75, 85, 99)',
  '--color-text-tertiary': 'rgb(107, 114, 128)',
  '--color-border-primary': 'rgba(0, 0, 0, 0.16)',
  '--color-border-secondary': 'rgba(0, 0, 0, 0.12)',
  '--color-border-tertiary': 'rgba(0, 0, 0, 0.1)',
}

const DARK_FALLBACK: WidgetThemeVars = {
  '--color-background-primary': 'rgb(21, 21, 23)',
  '--color-background-secondary': 'rgb(35, 35, 36)',
  '--color-background-tertiary': 'rgb(44, 44, 46)',
  '--color-text-primary': 'rgb(245, 246, 248)',
  '--color-text-secondary': 'rgb(165, 169, 176)',
  '--color-text-tertiary': 'rgb(122, 128, 138)',
  '--color-border-primary': 'rgba(255, 255, 255, 0.2)',
  '--color-border-secondary': 'rgba(255, 255, 255, 0.16)',
  '--color-border-tertiary': 'rgba(255, 255, 255, 0.12)',
}

function normalizeColorToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '')
}

function pickDistinctColor(candidates: readonly string[], excluded: readonly string[], fallback: string): string {
  const excludedSet = new Set(excluded.map(normalizeColorToken))
  for (const candidate of candidates) {
    const trimmed = candidate.trim()
    if (!trimmed) continue
    if (!excludedSet.has(normalizeColorToken(trimmed))) {
      return trimmed
    }
  }
  return fallback
}

/**
 * Map DSH's `--dsw-alias-*` CSS tokens into WorkBuddy's 9 core variables.
 * Uses inverse border mapping because `--dsw-alias-border-l1..l4` runs weakest→strongest
 * while WorkBuddy `--color-border-primary/secondary/tertiary` runs strongest→subtlest.
 */
export function resolveWidgetThemeVars(
  isDark: boolean,
  readToken: (tokenName: string) => string,
): WidgetThemeVars {
  const fallback = isDark ? DARK_FALLBACK : LIGHT_FALLBACK
  const read = (name: string): string => readToken(name).trim()

  const bgBase = read('--dsw-alias-bg-base')
  const bgLayer1 = read('--dsw-alias-bg-layer-1')
  const bgLayer2 = read('--dsw-alias-bg-layer-2')
  const bgLayer3 = read('--dsw-alias-bg-layer-3')
  const bgModule = read('--dsw-alias-bg-module-platform')
  const bgCard = read('--dsw-alias-card-fill')
  const bgOverlay = read('--dsw-alias-bg-overlay')

  const bgPrimary = bgBase || fallback['--color-background-primary']
  // Default DSH light theme sets bg-base and layer-1/2/3 all to #fff, so fall back to tonal surfaces when indistinguishable.
  const bgSecondary = isDark
    ? pickDistinctColor([bgLayer1, bgLayer2, bgModule], [bgPrimary], fallback['--color-background-secondary'])
    : pickDistinctColor([bgLayer2, bgModule, bgCard, bgLayer1], [bgPrimary], fallback['--color-background-secondary'])
  const bgTertiary = isDark
    ? pickDistinctColor([bgLayer2, bgLayer3, bgOverlay], [bgPrimary, bgSecondary], fallback['--color-background-tertiary'])
    : pickDistinctColor([bgLayer3, bgOverlay, bgModule], [bgPrimary, bgSecondary], fallback['--color-background-tertiary'])

  const textPrimary = read('--dsw-alias-label-primary') || fallback['--color-text-primary']
  const textSecondary = read('--dsw-alias-label-secondary') || fallback['--color-text-secondary']
  const textTertiary = read('--dsw-alias-label-tertiary') || fallback['--color-text-tertiary']

  const borderL4 = read('--dsw-alias-border-l4')
  const borderL3 = read('--dsw-alias-border-l3')
  const borderL2 = read('--dsw-alias-border-l2')
  const borderL1 = read('--dsw-alias-border-l1')

  return {
    '--color-background-primary': bgPrimary,
    '--color-background-secondary': bgSecondary,
    '--color-background-tertiary': bgTertiary,
    '--color-text-primary': textPrimary,
    '--color-text-secondary': textSecondary,
    '--color-text-tertiary': textTertiary,
    '--color-border-primary': borderL4 || borderL3 || fallback['--color-border-primary'],
    '--color-border-secondary': borderL3 || borderL2 || fallback['--color-border-secondary'],
    '--color-border-tertiary': borderL2 || borderL1 || fallback['--color-border-tertiary'],
  }
}

export function readHostWidgetTheme(): WidgetThemeSnapshot {
  if (typeof document === 'undefined' || !document.body) {
    return { isDark: false, vars: LIGHT_FALLBACK }
  }
  const isDark = document.body.hasAttribute(DARK_ATTRIBUTE)
  const computed = getComputedStyle(document.body)
  return {
    isDark,
    vars: resolveWidgetThemeVars(isDark, (tokenName) => computed.getPropertyValue(tokenName)),
  }
}

export function themeSnapshotsEqual(a: WidgetThemeSnapshot, b: WidgetThemeSnapshot): boolean {
  if (a.isDark !== b.isDark) return false
  for (const key of Object.keys(a.vars) as Array<keyof WidgetThemeVars>) {
    if (a.vars[key] !== b.vars[key]) return false
  }
  return true
}

export function subscribeHostWidgetTheme(
  onChange: (snapshot: WidgetThemeSnapshot) => void,
): () => void {
  if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') {
    return () => {}
  }

  let last = readHostWidgetTheme()
  let rafId = 0

  const checkAndNotify = () => {
    rafId = 0
    const next = readHostWidgetTheme()
    if (!themeSnapshotsEqual(last, next)) {
      last = next
      onChange(next)
    }
  }

  const scheduleCheck = () => {
    if (rafId !== 0) return
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(checkAndNotify)
    } else {
      checkAndNotify()
    }
  }

  const observer = new MutationObserver(scheduleCheck)
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: [DARK_ATTRIBUTE, 'style', 'class', 'data-theme'],
  })
  if (document.documentElement) {
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-theme'],
    })
  }

  return () => {
    observer.disconnect()
    if (rafId !== 0 && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }
}
