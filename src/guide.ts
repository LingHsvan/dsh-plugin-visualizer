import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const VISUALIZER_MODULES = ['diagram', 'mockup', 'interactive', 'chart', 'art'] as const
export type VisualizerModule = (typeof VISUALIZER_MODULES)[number]

const BASE_SECTIONS = [
  'getCoreDesignSystem',
  'getColorPalette',
  'getSvgSetup',
] as const

const MODULE_SECTION_MAP: Record<VisualizerModule, readonly string[]> = {
  diagram: ['getDiagramTypes'],
  mockup: ['getUIComponents', 'getInteractiveGuidance'],
  interactive: ['getUIComponents', 'getInteractiveGuidance'],
  chart: ['getUIComponents', 'getChartJsRules', 'getD3ChoroplethRules'],
  art: ['getArtGuidance'],
}

const ALL_EXPECTED_SECTIONS = [
  ...BASE_SECTIONS,
  'getDiagramTypes',
  'getUIComponents',
  'getInteractiveGuidance',
  'getChartJsRules',
  'getD3ChoroplethRules',
  'getArtGuidance',
] as const

const VALID_MODULE_SET = new Set<string>(VISUALIZER_MODULES)

export function isVisualizerModule(value: unknown): value is VisualizerModule {
  return typeof value === 'string' && VALID_MODULE_SET.has(value)
}

/**
 * Parse `<!-- source: SectionName -->` blocks from `visualizer-guidelines.md`.
 * Strips outer horizontal rule separators and any trailing Chinese reference appendix.
 */
export function parseGuideSections(markdown: string): Map<string, string> {
  const markerRegex = /<!--\s*source:\s*([A-Za-z0-9_]+)\s*-->/g
  const matches: Array<{ name: string; contentStart: number; markerStart: number }> = []
  let match: RegExpExecArray | null
  while ((match = markerRegex.exec(markdown)) !== null) {
    const name = match[1]
    if (!name) continue
    matches.push({
      name,
      markerStart: match.index,
      contentStart: match.index + match[0].length,
    })
  }

  const sections = new Map<string, string>()
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]!
    const next = matches[i + 1]
    const rawSlice = markdown.slice(current.contentStart, next ? next.markerStart : markdown.length)
    // Trim leading/trailing whitespace and drop standalone divider `---` (and appendix after last `---`).
    const cleaned = next
      ? rawSlice.replace(/\r?\n\s*---\s*$/, '').trim()
      : rawSlice.replace(/\r?\n\s*---\s*(?:\r?\n[\s\S]*)?$/, '').trim()
    sections.set(current.name, cleaned)
  }

  const missing = ALL_EXPECTED_SECTIONS.filter((key) => !sections.get(key))
  if (missing.length > 0) {
    throw new Error(`Visualization guide missing expected sections: ${missing.join(', ')}`)
  }
  return sections
}

export function resolveSectionNames(modules: readonly VisualizerModule[]): string[] {
  const ordered: string[] = []
  const seen = new Set<string>()
  const pushUnique = (sectionName: string) => {
    if (!seen.has(sectionName)) {
      seen.add(sectionName)
      ordered.push(sectionName)
    }
  }

  for (const base of BASE_SECTIONS) {
    pushUnique(base)
  }
  for (const mod of modules) {
    for (const sectionName of MODULE_SECTION_MAP[mod]) {
      pushUnique(sectionName)
    }
  }
  return ordered
}

export function buildVisualizerGuide(
  sections: ReadonlyMap<string, string>,
  modules: readonly VisualizerModule[],
): { sectionNames: string[]; guide: string } {
  const sectionNames = resolveSectionNames(modules)
  const chunks: string[] = []
  for (const sectionName of sectionNames) {
    const content = sections.get(sectionName)
    if (!content) {
      throw new Error(`Missing parsed visualization section: ${sectionName}`)
    }
    chunks.push(content)
  }
  return {
    sectionNames,
    guide: chunks.join('\n\n---\n\n'),
  }
}

export async function loadGuideSections(guidePath?: string): Promise<Map<string, string>> {
  const resolvedPath = guidePath ?? fileURLToPath(new URL('../assets/visualizer-guidelines.md', import.meta.url))
  const markdown = await readFile(resolvedPath, 'utf8')
  return parseGuideSections(markdown)
}
