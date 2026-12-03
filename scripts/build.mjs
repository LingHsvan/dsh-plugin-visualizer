import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdir, rm, readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const libDir = resolve(rootDir, 'lib')
const require = createRequire(import.meta.url)

const PLATFORM_MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

async function buildMorphdomInlineCode() {
  const morphdomEntry = require.resolve('morphdom')
  const result = await build({
    stdin: {
      contents: `import morphdom from ${JSON.stringify(morphdomEntry)}; window.__widgetMorphdom = morphdom;`,
      resolveDir: rootDir,
      loader: 'js',
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    minifyWhitespace: true,
    minifySyntax: true,
  })
  const code = result.outputFiles[0]?.text ?? ''
  if (!code) {
    throw new Error('Failed to bundle morphdom inline helper')
  }
  if (/<\/script/i.test(code)) {
    throw new Error('Bundled morphdom code contains unsafe </script sequence')
  }
  return code.trim()
}

function createVirtualMorphdomPlugin(morphdomCode) {
  return {
    name: 'virtual-morphdom',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^virtual:morphdom$/ }, () => ({
        path: 'virtual:morphdom',
        namespace: 'virtual-morphdom',
      }))
      pluginBuild.onLoad({ filter: /.*/, namespace: 'virtual-morphdom' }, () => ({
        contents: `export default ${JSON.stringify(morphdomCode)};`,
        loader: 'js',
      }))
    },
  }
}

function verifyClientExternals(metafile) {
  const allowed = new Set(PLATFORM_MODULES)
  const disallowed = []
  for (const output of Object.values(metafile.outputs ?? {})) {
    for (const imp of output.imports ?? []) {
      if (imp.external && !allowed.has(imp.path)) {
        disallowed.push(imp.path)
      }
    }
  }
  if (disallowed.length > 0) {
    throw new Error(`Client bundle has disallowed external imports: ${disallowed.join(', ')}`)
  }
}

async function main() {
  await rm(libDir, { recursive: true, force: true })
  await mkdir(libDir, { recursive: true })

  // 1. Verify required assets exist
  const requiredAssets = [
    'visualizer-guidelines.md',
    '01-root-vars.css',
    '02-widget-base.css',
    '03-root-typography.css',
    '05-theme-static-root.css',
    'visualizer.skill.md',
  ]
  for (const file of requiredAssets) {
    await stat(resolve(rootDir, 'assets', file))
  }

  // 2. Bundle Host plugin (.) -> lib/index.js
  await build({
    entryPoints: [resolve(rootDir, 'src/index.ts')],
    outfile: resolve(libDir, 'index.js'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    sourcemap: true,
    external: ['@deepseek-ai/cordis', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-tools', 'node:*'],
    logLevel: 'info',
  })

  // 3. Build morphdom inline helper + bundle Client plugin (./client) -> lib/client.js
  const morphdomCode = await buildMorphdomInlineCode()
  const pkg = JSON.parse(await readFile(resolve(rootDir, 'package.json'), 'utf8'))
  const moduleId = pkg.name

  const clientResult = await build({
    entryPoints: [resolve(rootDir, 'src/client/index.ts')],
    outfile: resolve(libDir, 'client.js'),
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    jsx: 'automatic',
    sourcemap: true,
    metafile: true,
    external: PLATFORM_MODULES,
    loader: { '.css': 'text' },
    plugins: [createVirtualMorphdomPlugin(morphdomCode)],
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.MODE': '"production"',
      'import.meta.env': '{"MODE":"production"}',
    },
    banner: {
      js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(moduleId)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;`,
    },
    footer: {
      js: 'return module.exports; } });',
    },
    logLevel: 'info',
  })

  verifyClientExternals(clientResult.metafile)
  console.log(`Built ${moduleId}: lib/index.js & lib/client.js (morphdom inline: ${morphdomCode.length} bytes)`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
