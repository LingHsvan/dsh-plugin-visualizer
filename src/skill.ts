import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'

export const VISUALIZER_SKILL_PROVIDER_NAME = 'dsh-plugin-visualizer'
export const BUNDLED_SKILL_RANK = 600

const SKILL_BODY_URL = new URL('../assets/visualizer.skill.md', import.meta.url)
const RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('../assets/', import.meta.url)),
} as const
const INVOCATION = { modelInvocable: true, userInvocable: true } as const

interface SkillInvocationPolicy {
  readonly modelInvocable: boolean
  readonly userInvocable: boolean
}

interface SkillResourceBase {
  readonly kind: 'directory'
  readonly path: string
}

interface SkillSummary {
  readonly path?: string
  readonly name: string
  readonly description: string
  readonly whenToUse?: string
  readonly invocation: SkillInvocationPolicy
  readonly source: 'bundled'
  readonly provider: string
  readonly resourceBase?: SkillResourceBase
}

export interface VisualizerSkillCandidate extends SkillSummary {
  readonly rank: number
  readonly locator: unknown
  readonly metadata?: Readonly<Record<string, unknown>>
}

export interface VisualizerSkillDefinition extends SkillSummary {
  readonly content: string
  readonly metadata?: Readonly<Record<string, unknown>>
}

interface SkillLookupOptions {
  readonly cwd?: string | undefined
  readonly signal?: AbortSignal | undefined
}

interface SkillProvider {
  readonly name: string
  list(options?: SkillLookupOptions): Promise<VisualizerSkillCandidate[]>
  get(candidate: VisualizerSkillCandidate, options?: SkillLookupOptions): Promise<VisualizerSkillDefinition>
}

interface SkillProviderControl {
  readonly signal: AbortSignal
  invalidate(): void
}

interface SkillsServiceLike {
  registerProvider(create: (control: SkillProviderControl) => SkillProvider): () => void
}

export interface ParsedVisualizerSkill {
  readonly name: string
  readonly description: string
  readonly body: string
}

export function parseVisualizerSkill(markdown: string): ParsedVisualizerSkill {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(markdown)
  if (!frontmatter) {
    throw new Error('Visualizer skill is missing YAML frontmatter')
  }
  const metadata = frontmatter[1]!
  const name = /^name:\s*(.+)$/m.exec(metadata)?.[1]?.trim()
  const description = /^description:\s*(.+)$/m.exec(metadata)?.[1]?.trim()
  if (!name || !description) {
    throw new Error('Visualizer skill frontmatter must define name and description')
  }
  return {
    name,
    description,
    body: markdown.slice(frontmatter[0].length).trim(),
  }
}

async function readVisualizerSkill(signal?: AbortSignal): Promise<ParsedVisualizerSkill> {
  signal?.throwIfAborted()
  const markdown = await readFile(SKILL_BODY_URL, { encoding: 'utf8', signal })
  signal?.throwIfAborted()
  return parseVisualizerSkill(markdown)
}

function createCandidate(skill: ParsedVisualizerSkill): VisualizerSkillCandidate {
  return {
    name: skill.name,
    description: skill.description,
    invocation: INVOCATION,
    provider: VISUALIZER_SKILL_PROVIDER_NAME,
    source: 'bundled',
    resourceBase: RESOURCE_BASE,
    rank: BUNDLED_SKILL_RANK,
    locator: SKILL_BODY_URL,
  }
}

const provider: SkillProvider = {
  name: VISUALIZER_SKILL_PROVIDER_NAME,
  async list(options): Promise<VisualizerSkillCandidate[]> {
    return [createCandidate(await readVisualizerSkill(options?.signal))]
  },
  async get(_candidate, options): Promise<VisualizerSkillDefinition> {
    const skill = await readVisualizerSkill(options?.signal)
    return {
      name: skill.name,
      description: skill.description,
      invocation: INVOCATION,
      provider: VISUALIZER_SKILL_PROVIDER_NAME,
      source: 'bundled',
      resourceBase: RESOURCE_BASE,
      content: skill.body,
    }
  },
}

/** Register the bundled visualizer skill; Cordis owns the returned provider disposer. */
export function registerVisualizerSkillProvider(ctx: Context): () => void {
  const skills = (ctx as unknown as { readonly skills: SkillsServiceLike }).skills
  return skills.registerProvider(() => provider)
}
