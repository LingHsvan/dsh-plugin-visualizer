import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { build as esbuild } from 'esbuild'
import {
  ToolArgsError,
  assertSupportedJsonSchema,
} from '@deepseek-ai/dsh-tools'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')

async function loadClientModulesForTest() {
  const result = await esbuild({
    stdin: {
      contents: `
        export * from './src/client/widget-stream.ts';
        export * from './src/client/widget-theme.ts';
        export * from './src/client/widget-images.ts';
        export * from './src/client/widget-html.ts';
      `,
      resolveDir: rootDir,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    loader: { '.css': 'text' },
    plugins: [
      {
        name: 'test-virtual-morphdom',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^virtual:morphdom$/ }, () => ({
            path: 'virtual:morphdom',
            namespace: 'test-virtual-morphdom',
          }))
          pluginBuild.onLoad({ filter: /.*/, namespace: 'test-virtual-morphdom' }, () => ({
            contents: 'export default "window.__widgetMorphdom=function(){};";',
            loader: 'js',
          }))
        },
      },
    ],
  })

  const dataUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text, 'utf8').toString('base64')}`
  return await import(dataUrl)
}

test('Host guide parser & module mapping match WorkBuddy specification', async () => {
  const hostMod = await import(new URL('../lib/index.js', import.meta.url).href)
  const sections = await hostMod.loadGuideSections()

  assert.equal(sections.size, 9)
  assert.ok(!sections.get('getArtGuidance').includes('模块与片段对照'))

  const chartOnly = hostMod.buildVisualizerGuide(sections, ['chart'])
  assert.deepEqual(chartOnly.sectionNames, [
    'getCoreDesignSystem',
    'getColorPalette',
    'getSvgSetup',
    'getUIComponents',
    'getChartJsRules',
    'getD3ChoroplethRules',
  ])

  const deduped = hostMod.buildVisualizerGuide(sections, ['mockup', 'interactive', 'chart', 'diagram', 'art'])
  assert.deepEqual(deduped.sectionNames, [
    'getCoreDesignSystem',
    'getColorPalette',
    'getSvgSetup',
    'getUIComponents',
    'getInteractiveGuidance',
    'getChartJsRules',
    'getD3ChoroplethRules',
    'getDiagramTypes',
    'getArtGuidance',
  ])
  assert.ok(deduped.guide.includes('\n\n---\n\n'))
})

test('Host tools pass DSH JSON Schema validation and enforce compact outputs', async () => {
  const hostMod = await import(new URL('../lib/index.js', import.meta.url).href)
  const registered = []
  const mockCtx = {
    tools: {
      register(def) {
        registered.push(def)
        return () => {}
      },
    },
  }

  hostMod.apply(mockCtx)
  assert.equal(hostMod.name, 'dsh-plugin-visualizer')
  assert.deepEqual([...hostMod.inject], ['tools'])
  assert.equal(registered.length, 2)

  const readMe = registered.find((t) => t.name === 'visualizer_read_me')
  const renderWidget = registered.find((t) => t.name === 'render_widget')
  assert.ok(readMe && renderWidget)

  // Validate compiled schemas cleanly via @deepseek-ai/dsh-tools validator.
  assertSupportedJsonSchema(readMe.parameters)
  assertSupportedJsonSchema(readMe.output.schema)
  assertSupportedJsonSchema(renderWidget.parameters)
  assertSupportedJsonSchema(renderWidget.output.schema)

  await assert.rejects(
    () => readMe.execute({ modules: [] }, { signal: new AbortController().signal }),
    ToolArgsError,
  )
  await assert.rejects(
    () => readMe.execute({ modules: ['invalid'] }, { signal: new AbortController().signal }),
    ToolArgsError,
  )

  const guideRes = await readMe.execute(
    { modules: ['diagram', 'art'] },
    { signal: new AbortController().signal },
  )
  assert.deepEqual(guideRes.modules, ['diagram', 'art'])
  assert.deepEqual(guideRes.sections, [
    'getCoreDesignSystem',
    'getColorPalette',
    'getSvgSetup',
    'getDiagramTypes',
    'getArtGuidance',
  ])
  assert.ok(guideRes.guide.includes('Visualizer Core Design System'))
  assert.ok(guideRes.guide.includes('Art and illustration'))

  await assert.rejects(
    () => renderWidget.execute({ title: '  ', widget_code: '<div>ok</div>' }, { signal: new AbortController().signal }),
    ToolArgsError,
  )
  await assert.rejects(
    () => renderWidget.execute({ title: 'Test', widget_code: '   ' }, { signal: new AbortController().signal }),
    ToolArgsError,
  )

  const widgetRes = await renderWidget.execute(
    { title: '  Architecture Diagram  ', widget_code: '<svg viewBox="0 0 10 10"></svg>' },
    { signal: new AbortController().signal },
  )
  assert.deepEqual(widgetRes, { ok: true, title: 'Architecture Diagram' })
  assert.equal('widget_code' in widgetRes, false)
  const renderedBlocks = renderWidget.output.render(
    { title: 'Architecture Diagram', widget_code: '<svg/>' },
    widgetRes,
  )
  assert.deepEqual(renderedBlocks, [{ type: 'text', text: 'Rendered widget: Architecture Diagram' }])
})

test('Client bundle adheres to __ModuleLoader__ wrapper and PLATFORM_MODULES externals', async () => {
  const clientBundle = await readFile(resolve(rootDir, 'lib/client.js'), 'utf8')
  const registeredFactories = []
  const requiredExternals = new Set()

  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(entry) {
          registeredFactories.push(entry)
        },
      },
    },
    console,
    setTimeout,
    clearTimeout,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    WeakMap,
    Promise,
    JSON,
    URL,
    Date,
  }
  sandbox.globalThis = sandbox

  vm.runInNewContext(clientBundle, sandbox)
  assert.equal(registeredFactories.length, 1)
  assert.equal(registeredFactories[0].id, 'dsh-plugin-visualizer')

  const fakePlatform = {
    react: {
      createElement: () => null,
      useMemo: (fn) => fn(),
      useState: (init) => [init, () => {}],
      useRef: (init) => ({ current: init }),
      useEffect: () => {},
      useCallback: (fn) => fn,
    },
    'react/jsx-runtime': {
      jsx: () => null,
      jsxs: () => null,
      Fragment: Symbol.for('react.fragment'),
    },
    '@deepseek-ai/dsh-client-ui-primitives': {
      DisclosureRow: () => null,
      IconLayersOutlineRegular: () => null,
    },
  }

  const exports = registeredFactories[0].factory((id) => {
    requiredExternals.add(id)
    if (!(id in fakePlatform)) {
      throw new Error(`Unexpected external require: ${id}`)
    }
    return fakePlatform[id]
  })

  assert.deepEqual([...requiredExternals].sort(), [
    '@deepseek-ai/dsh-client-ui-primitives',
    'react',
    'react/jsx-runtime',
  ])
  assert.equal(exports.name, 'dsh-plugin-visualizer')
  assert.deepEqual([...exports.inject], ['slots', 'sessions'])

  const slotRegistrations = []
  const sentPrompts = []
  const effectCleanups = []

  exports.apply({
    effect(fn) {
      effectCleanups.push(fn())
      return () => {}
    },
    slots: {
      inject(_slotName, setup) {
        for (const dispose of setup()) {
          assert.equal(typeof dispose, 'function')
        }
        return () => {}
      },
      register(opts, component) {
        slotRegistrations.push({ opts, component })
        return () => {}
      },
    },
    sessions: {
      scope(sessionId) {
        return {
          get(serviceName) {
            if (serviceName === 'conversation') {
              return {
                async send(text) {
                  sentPrompts.push({ sessionId, text })
                },
              }
            }
            return undefined
          },
        }
      },
    },
  })

  assert.equal(slotRegistrations.length, 2)
  assert.equal(slotRegistrations[0].opts.key, 'visualizer_read_me')
  assert.equal(slotRegistrations[1].opts.key, 'render_widget')

  const injected = slotRegistrations[1].opts.inject('sess-42')
  await injected.sendPrompt('Analyze bottleneck')
  assert.deepEqual(sentPrompts, [{ sessionId: 'sess-42', text: 'Analyze bottleneck' }])
})

test('Streaming sanitizer, script extractor, local image scanner, theme mapper, and srcdoc HTML behave accurately', async () => {
  const clientMod = await loadClientModulesForTest()

  // 1. Streaming sanitization
  const partialHtml = [
    '```html',
    '<div class="card"><h1>Chart</h1>',
    '<script>alert(1)</script>',
    '<style>.a{color:red}</style>',
    '<svg viewBox="0 0 10 10"><rect x="1" ',
  ].join('\n')
  const sanitized = clientMod.sanitizeStreamingMarkup(partialHtml)
  assert.ok(!sanitized.includes('alert(1)'))
  assert.ok(!sanitized.includes('<script'))
  assert.ok(!sanitized.includes('<rect x="1"'))
  assert.ok(sanitized.includes('<h1>Chart</h1>'))
  assert.ok(sanitized.includes('<style>.a{color:red}</style>'))

  const unclosedStyle = '<p>Hi</p><style>.pending { color:'
  assert.equal(clientMod.sanitizeStreamingMarkup(unclosedStyle), '<p>Hi</p>')

  // 2. Settled script extraction
  const settledHtml = `
    <div id="chart-wrap"><canvas id="c"></canvas></div>
    <script type="application/json" id="seed-data">{"v":[1,2]}</script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js" crossorigin="anonymous" defer></script>
    <script>console.log('init chart');</script>
    <script type="module">import * as d3 from 'https://esm.sh/d3@7'; console.log(d3);</script>
  `
  const settled = clientMod.parseSettledWidget(settledHtml)
  assert.ok(settled.markup.includes('seed-data'))
  assert.ok(!settled.markup.includes('chart.umd.min.js'))
  assert.equal(settled.externalScripts.length, 1)
  assert.equal(settled.externalScripts[0].src, 'https://cdn.jsdelivr.net/npm/chart.js@4/dist/chart.umd.min.js')
  assert.equal(settled.externalScripts[0].attrs.crossorigin, 'anonymous')
  assert.equal('defer' in settled.externalScripts[0].attrs, false)
  assert.equal(settled.inlineScripts.length, 2)
  assert.equal(settled.inlineScripts[0].isModule, false)
  assert.equal(settled.inlineScripts[1].isModule, true)

  // 3. Local image ref scanner & cross-platform path resolver
  const imageMarkup = `
    <img src="https://cdn.jsdelivr.net/a.png" />
    <img src="data:image/png;base64,AAA" />
    <img src="blob:https://example.com/123" />
    <img src="./figures/chart.png" />
    <img src="C:\\Projects\\demo\\img.jpg" />
    <svg><image href="../shared/logo.svg" /><image xlink:href="/tmp/bg.webp" /></svg>
  `
  assert.deepEqual(clientMod.scanLocalImageRefs(imageMarkup), [
    './figures/chart.png',
    'C:\\Projects\\demo\\img.jpg',
    '../shared/logo.svg',
    '/tmp/bg.webp',
  ])
  assert.equal(
    clientMod.resolveLocalAssetPath('./figures/chart.png', 'C:\\repo\\sub'),
    'C:\\repo\\sub\\figures\\chart.png',
  )
  assert.equal(
    clientMod.resolveLocalAssetPath('../shared/logo.svg', '/workspace/app'),
    '/workspace/shared/logo.svg',
  )
  assert.equal(
    clientMod.resolveLocalAssetPath('~/pic.png', '/workspace/app', '/home/alice'),
    '/home/alice/pic.png',
  )

  // 4. DSH Theme mapping (checking inverse border order and light surface fallback)
  const lightTokens = {
    '--dsw-alias-bg-base': '#fff',
    '--dsw-alias-bg-layer-1': '#fff',
    '--dsw-alias-bg-layer-2': '#fff',
    '--dsw-alias-bg-layer-3': '#fff',
    '--dsw-alias-bg-module-platform': 'rgb(245, 246, 247)',
    '--dsw-alias-bg-overlay': 'rgb(233, 236, 242)',
    '--dsw-alias-label-primary': '#111',
    '--dsw-alias-label-secondary': '#555',
    '--dsw-alias-label-tertiary': '#888',
    '--dsw-alias-border-l1': 'rgba(0,0,0,0.04)',
    '--dsw-alias-border-l2': 'rgba(0,0,0,0.1)',
    '--dsw-alias-border-l3': 'rgba(0,0,0,0.12)',
    '--dsw-alias-border-l4': 'rgba(0,0,0,0.16)',
  }
  const lightMapped = clientMod.resolveWidgetThemeVars(false, (k) => lightTokens[k] ?? '')
  assert.equal(lightMapped['--color-background-primary'], '#fff')
  assert.equal(lightMapped['--color-background-secondary'], 'rgb(245, 246, 247)')
  assert.equal(lightMapped['--color-background-tertiary'], 'rgb(233, 236, 242)')
  assert.equal(lightMapped['--color-border-primary'], 'rgba(0,0,0,0.16)')
  assert.equal(lightMapped['--color-border-secondary'], 'rgba(0,0,0,0.12)')
  assert.equal(lightMapped['--color-border-tertiary'], 'rgba(0,0,0,0.1)')

  // 5. Srcdoc HTML CSS order, strict root container, CSP, and syntax validity
  const srcdoc = clientMod.buildWidgetSrcdoc({
    frameId: 'test-frame',
    initialTheme: { isDark: true, vars: lightMapped },
  })
  assert.ok(srcdoc.includes(`<meta http-equiv="Content-Security-Policy" content="${clientMod.WIDGET_CSP}" />`))
  assert.ok(srcdoc.includes('<div id="root"></div>'))

  const idx05 = srcdoc.indexOf('--color-background-tertiary: #333333;')
  const idx03 = srcdoc.indexOf('/* 字体 */', idx05 + 1)
  const idx01 = srcdoc.indexOf('--viz-series-1', idx03 + 1)
  const idx02 = srcdoc.indexOf('.c-purple', idx01 + 1)
  assert.ok(idx05 > 0 && idx03 > idx05 && idx01 > idx03 && idx02 > idx01, 'CSS injection order must be 05 -> 03 -> 01 -> 02')

  // Syntax check all inline <script> blocks inside generated srcdoc.
  const scriptMatches = [...srcdoc.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scriptMatches.length, 2)
  for (const m of scriptMatches) {
    assert.doesNotThrow(() => new vm.Script(m[1]))
  }

  // Simulate bootstrap runtime inside mock iframe window to verify theme sync, matchMedia, sendPrompt, and origin guard.
  const parentPosted = []
  const styleProps = new Map()
  const attrs = new Map()
  const htmlClasses = new Set()
  const bodyClasses = new Set()
  const windowListeners = new Map()
  const dispatchedEvents = []

  const makeClassList = (set) => ({
    toggle(cls, force) {
      if (force === undefined) {
        if (set.has(cls)) {
          set.delete(cls)
          return false
        }
        set.add(cls)
        return true
      }
      if (force) set.add(cls)
      else set.delete(cls)
      return force
    },
    has: (cls) => set.has(cls),
  })

  const parentWindow = {
    postMessage(msg) {
      parentPosted.push(msg)
    },
  }

  const rootEl = {
    getBoundingClientRect: () => ({ height: 140 }),
    querySelectorAll: () => [],
    innerHTML: '',
  }

  const fakeWindow = {
    parent: parentWindow,
    matchMedia: (q) => ({
      matches: q.includes('min-width'),
      media: q,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false },
    }),
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, [])
      windowListeners.get(type).push(fn)
    },
    dispatchEvent(ev) {
      dispatchedEvents.push(ev)
      return true
    },
  }

  const bootstrapSandbox = {
    window: fakeWindow,
    document: {
      documentElement: {
        style: {
          colorScheme: '',
          setProperty: (k, v) => styleProps.set(k, v),
          removeProperty: (k) => styleProps.delete(k),
        },
        setAttribute: (k, v) => attrs.set(k, v),
        classList: makeClassList(htmlClasses),
      },
      body: {
        classList: makeClassList(bodyClasses),
        appendChild() {},
      },
      getElementById: (id) => (id === 'root' ? rootEl : null),
    },
    CustomEvent: class CustomEvent {
      constructor(type, init) {
        this.type = type
        this.detail = init?.detail
      }
    },
    MediaQueryListEvent: class MediaQueryListEvent {
      constructor(type, init) {
        this.type = type
        this.matches = init?.matches
        this.media = init?.media
      }
    },
    Blob: globalThis.Blob,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    console,
  }
  bootstrapSandbox.globalThis = bootstrapSandbox

  vm.runInNewContext(scriptMatches[1][1], bootstrapSandbox)

  assert.equal(attrs.get('data-widget-theme'), 'dark')
  assert.equal(bootstrapSandbox.document.documentElement.style.colorScheme, 'dark')
  assert.equal(htmlClasses.has('dark'), true)
  assert.equal(styleProps.get('--color-background-primary'), '#fff')
  assert.equal(parentPosted[0].type, 'widget:ready')
  assert.equal(parentPosted[0].frameId, 'test-frame')

  // Fake matchMedia responds live & notifies listeners when host theme switches.
  const darkQuery = fakeWindow.matchMedia('(prefers-color-scheme: dark)')
  const lightQuery = fakeWindow.matchMedia('(prefers-color-scheme: light)')
  const otherQuery = fakeWindow.matchMedia('(min-width: 800px)')
  assert.equal(darkQuery.matches, true)
  assert.equal(lightQuery.matches, false)
  assert.equal(otherQuery.matches, true)

  const mediaEvents = []
  darkQuery.addEventListener('change', (ev) => mediaEvents.push(ev.matches))
  darkQuery.onchange = (ev) => mediaEvents.push(`on:${ev.matches}`)

  const msgHandlers = windowListeners.get('message') ?? []
  assert.ok(msgHandlers.length > 0)

  // Forged source should be ignored.
  msgHandlers[0]({
    source: {},
    data: { type: 'widget:theme', frameId: 'test-frame', isDark: false, vars: { '--color-background-primary': '#ffffff' } },
  })
  assert.equal(darkQuery.matches, true)

  // Trusted parent source switches to light theme cleanly & cleans previous injected vars.
  msgHandlers[0]({
    source: parentWindow,
    data: {
      type: 'widget:theme',
      frameId: 'test-frame',
      isDark: false,
      vars: { '--color-background-primary': '#fafafa' },
    },
  })
  assert.equal(darkQuery.matches, false)
  assert.equal(lightQuery.matches, true)
  assert.equal(htmlClasses.has('dark'), false)
  assert.equal(styleProps.has('--color-border-tertiary'), false)
  assert.equal(styleProps.get('--color-background-primary'), '#fafafa')
  assert.deepEqual([...mediaEvents], ['on:false', false])
  assert.ok(dispatchedEvents.some((ev) => ev.type === 'widget:themechange' && ev.detail.isDark === false))

  // sendPrompt bridge ignores blank text and forwards trimmed text with frameId.
  fakeWindow.sendPrompt('   ')
  fakeWindow.sendPrompt('  Explain latency spikes  ')
  const promptMsg = parentPosted.find((m) => m.type === 'widget:sendPrompt')
  assert.deepEqual({ ...promptMsg }, {
    type: 'widget:sendPrompt',
    frameId: 'test-frame',
    prompt: 'Explain latency spikes',
  })
})
