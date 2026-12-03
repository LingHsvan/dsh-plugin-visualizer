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
        export * from './src/client/turn-widgets.ts';
        export * from './src/widget-record.ts';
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

test('Host render_widget emits durable plugin:visualizer/widget event when session is available', async () => {
  const hostMod = await import(new URL('../lib/index.js', import.meta.url).href)

  // 1. Session event-log fallback resolution (turn/start without turn/end)
  const registeredTools = []
  hostMod.apply({
    tools: {
      register(def) {
        registeredTools.push(def)
        return () => {}
      },
    },
  })
  const renderWidget = registeredTools.find((t) => t.name === 'render_widget')
  assert.ok(renderWidget)

  const appended = []
  const mockSessionWithOpenTurn = {
    header: { cwd: '/workspace/demo' },
    snapshotEvents() {
      return [
        { type: 'turn/start', data: { turn: 1 } },
        { type: 'turn/end', data: { turn: 1 } },
        { type: 'turn/start', data: { turn: 3 } },
      ]
    },
    append(type, data) {
      appended.push({ type, data })
    },
  }

  const res = await renderWidget.execute(
    { title: '  Revenue Trend  ', widget_code: '<div>chart</div>' },
    {
      signal: new AbortController().signal,
      callId: 'call_rev_1',
      agent: { session: mockSessionWithOpenTurn },
    },
  )
  assert.deepEqual(res, { ok: true, title: 'Revenue Trend' })
  assert.equal(appended.length, 1)
  assert.equal(appended[0].type, hostMod.PLUGIN_WIDGET_EVENT_TYPE)
  assert.equal(hostMod.PLUGIN_WIDGET_EVENT_TYPE, 'plugin:visualizer/widget')
  assert.equal(hostMod.isVisualizerWidgetRecord(appended[0].data), true)
  assert.equal(typeof appended[0].data.id, 'string')
  assert.ok(appended[0].data.id.length > 0)
  assert.equal(appended[0].data.turn, 3)
  assert.equal(appended[0].data.callId, 'call_rev_1')
  assert.equal(appended[0].data.title, 'Revenue Trend')
  assert.equal(appended[0].data.widget_code, '<div>chart</div>')
  assert.equal(appended[0].data.cwd, '/workspace/demo')

  // Validation failures must not append session events.
  await assert.rejects(
    () =>
      renderWidget.execute(
        { title: '   ', widget_code: '<div>chart</div>' },
        { signal: new AbortController().signal, agent: { session: mockSessionWithOpenTurn } },
      ),
    ToolArgsError,
  )
  assert.equal(appended.length, 1)

  // 2. Host context `agents.turnBoundaryOf(session)` resolution + unique widget ids
  const agentTools = []
  hostMod.apply({
    get(serviceName) {
      if (serviceName === 'agents') {
        return {
          turnBoundaryOf() {
            return { openTurnStartSeq: 42, lastTurn: 7 }
          },
        }
      }
      return undefined
    },
    tools: {
      register(def) {
        agentTools.push(def)
        return () => {}
      },
    },
  })
  const agentRenderWidget = agentTools.find((t) => t.name === 'render_widget')
  const agentAppended = []
  const closedMockSession = {
    snapshotEvents() {
      return [
        { type: 'turn/start', data: { turn: 7 } },
        { type: 'turn/end', data: { turn: 7 } },
      ]
    },
    append(type, data) {
      agentAppended.push({ type, data })
    },
  }
  await agentRenderWidget.execute(
    { title: 'First', widget_code: '<svg id="a"></svg>' },
    { signal: new AbortController().signal, agent: { session: closedMockSession } },
  )
  await agentRenderWidget.execute(
    { title: 'Second', widget_code: '<svg id="b"></svg>' },
    { signal: new AbortController().signal, agent: { session: closedMockSession } },
  )
  assert.equal(agentAppended.length, 2)
  assert.equal(agentAppended[0].data.turn, 7)
  assert.equal(agentAppended[1].data.turn, 7)
  assert.notEqual(agentAppended[0].data.id, agentAppended[1].data.id)
})

test('Client bundle registers turnTail renderer, compact status row, and conversation event definition', async () => {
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

  const DisclosureRowSymbol = Symbol.for('test.DisclosureRow')
  const IconLayersSymbol = Symbol.for('test.IconLayersOutlineRegular')
  const IconEyeSymbol = Symbol.for('test.IconEyeOutlineRegular')

  const fakePlatform = {
    react: {
      createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
      useMemo: (fn) => fn(),
      useState: (init) => [init, () => {}],
      useRef: (init) => ({ current: init }),
      useEffect: () => {},
      useCallback: (fn) => fn,
    },
    'react/jsx-runtime': {
      jsx: (type, props) => ({ type, props }),
      jsxs: (type, props) => ({ type, props }),
      Fragment: Symbol.for('react.fragment'),
    },
    '@deepseek-ai/dsh-client-ui-primitives': {
      DisclosureRow: DisclosureRowSymbol,
      IconLayersOutlineRegular: IconLayersSymbol,
      IconEyeOutlineRegular: IconEyeSymbol,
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
  assert.deepEqual([...exports.inject], ['slots', 'sessions', 'uiConversation'])

  const slotRegistrations = []
  const injectedSlots = []
  const registeredEventDefinitions = []
  const registeredLocaleDicts = []
  const sentPrompts = []
  const effectCleanups = []

  exports.apply({
    effect(fn) {
      effectCleanups.push(fn())
      return () => {}
    },
    get(serviceName) {
      if (serviceName === 'remote') {
        return { $host: { home: '/home/tester' } }
      }
      if (serviceName === 'locale') {
        return {
          getSnapshot: () => ({ active: 'zh' }),
          register: (ns, dicts) => {
            registeredLocaleDicts.push({ ns, dicts })
            return () => {}
          },
          bind: () => (key) => registeredLocaleDicts[0]?.dicts?.zh?.[key] ?? key,
        }
      }
      return undefined
    },
    uiConversation: {
      events: {
        register(def) {
          registeredEventDefinitions.push(def)
          return () => {}
        },
      },
    },
    slots: {
      inject(slotName, setup) {
        injectedSlots.push(slotName)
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

  assert.equal(registeredEventDefinitions.length, 1)
  assert.equal(registeredEventDefinitions[0].kind, 'visualizer')
  assert.equal(registeredLocaleDicts.length, 1)
  assert.equal(registeredLocaleDicts[0].ns, 'visualizer')
  assert.deepEqual(injectedSlots, ['conversation.chat.turnTail', 'tool.call.toolview'])
  assert.equal(slotRegistrations.length, 3)

  const turnTailReg = slotRegistrations.find((r) => r.opts.name === 'conversation.chat.turnTail')
  const guideReg = slotRegistrations.find((r) => r.opts.key === 'visualizer_read_me')
  const widgetRowReg = slotRegistrations.find((r) => r.opts.key === 'render_widget')
  assert.ok(turnTailReg && guideReg && widgetRowReg)
  assert.equal(turnTailReg.opts.id, 'dsh-plugin-visualizer')

  const tailInjected = turnTailReg.opts.inject('sess-42')
  assert.equal(tailInjected.visualizerHome, '/home/tester')
  assert.ok(tailInjected.visualizerLocale && typeof tailInjected.visualizerLocale.bind === 'function')
  assert.equal('home' in tailInjected, false)
  assert.equal('sendPrompt' in tailInjected, false)
  assert.equal('localeService' in tailInjected, false)
  await tailInjected.visualizerSendPrompt('Analyze bottleneck')
  assert.deepEqual(sentPrompts, [{ sessionId: 'sess-42', text: 'Analyze bottleneck' }])

  // Verify conversation event projection (turn/start -> widget update -> deduplication -> buildLocationData)
  const def = registeredEventDefinitions[0]
  const startEvent = { type: 'turn/start', seq: 1, time: 100, data: { turn: 2 } }
  assert.deepEqual({ ...def.match(startEvent) }, { id: '2', role: 'start' })
  let turnState = def.start({ id: '2' }, { event: startEvent })
  assert.equal(def.buildLocationData({ id: '2', state: turnState }, 'turn', null), null)

  const widgetEvent1 = {
    type: 'plugin:visualizer/widget',
    seq: 2,
    time: 101,
    ignorable: true,
    data: { id: 'w-1', turn: 2, title: 'Traffic Trend', widget_code: '<svg id="one"></svg>' },
  }
  const widgetEventMalformed = {
    type: 'plugin:visualizer/widget',
    seq: 3,
    time: 102,
    ignorable: true,
    data: { id: 'bad', title: 'Missing turn', widget_code: '<svg></svg>' },
  }
  assert.deepEqual({ ...def.match(widgetEvent1) }, { id: '2', role: 'update' })
  assert.equal(def.match(widgetEventMalformed), null)

  turnState = def.update({ id: '2', state: turnState }, { event: widgetEvent1 })
  // Duplicate id should be ignored.
  turnState = def.update({ id: '2', state: turnState }, { event: widgetEvent1 })
  assert.equal(turnState.widgets.length, 1)

  const locData1 = def.buildLocationData({ id: '2', state: turnState }, 'turn', null)
  assert.equal(locData1.kind, 'turn')
  assert.equal(locData1.turn, 2)
  assert.equal(locData1.key, 'visualizer')
  assert.equal(locData1.value.length, 1)
  assert.equal(def.buildLocationData({ id: '2', state: turnState }, 'turn', locData1), locData1)
  assert.equal(def.buildLocationData({ id: '2', state: turnState }, 'step', null), null)

  // Verify WidgetToolView renders a compact DisclosureRow status bar (no iframe)
  const widgetRowInjected = widgetRowReg.opts.inject('sess-42')
  const makeArgs = (titleVal) => ({
    has: (k) => k === 'title',
    complete: () => true,
    text: (k) => (k === 'title' ? titleVal : undefined),
    value: (k) => (k === 'title' ? titleVal : undefined),
    keys: () => ['title'],
    closed: () => false,
  })

  const preparingTree = widgetRowReg.component({
    ...widgetRowInjected,
    useDisclosure: () => ({ expanded: false, setExpanded: () => {}, toggle: () => {} }),
    callId: 'c1',
    toolName: 'render_widget',
    phase: 'preparing',
    block: { phase: 'preparing', callId: 'c1', name: 'render_widget', turn: 2, step: 1, time: 1, args: makeArgs('Sales Chart') },
  })
  assert.equal(preparingTree.type, DisclosureRowSymbol)
  assert.equal(preparingTree.props.running, true)
  assert.equal(preparingTree.props.expandable, false)
  assert.equal(preparingTree.props.title, '正在生成可视化组件')
  assert.equal(preparingTree.props.collapsedContent.props.children, 'Sales Chart')

  const settledRowTree = widgetRowReg.component({
    ...widgetRowInjected,
    useDisclosure: () => ({ expanded: false, setExpanded: () => {}, toggle: () => {} }),
    callId: 'c1',
    toolName: 'render_widget',
    phase: 'result',
    block: {
      kind: 'tool-result',
      seq: 5,
      time: 2,
      callId: 'c1',
      name: 'render_widget',
      args: makeArgs(undefined),
      call: { name: 'render_widget', argsRaw: JSON.stringify({ title: 'Sales Chart', widget_code: '<svg/>' }) },
      content: [{ type: 'text', text: 'Rendered widget: Sales Chart' }],
      isError: false,
    },
  })
  assert.equal(settledRowTree.type, DisclosureRowSymbol)
  assert.equal(settledRowTree.props.running, false)
  assert.equal(settledRowTree.props.expandable, false)
  assert.equal(settledRowTree.props.title, '已生成可视化组件')
  assert.equal(settledRowTree.props.collapsedContent.props.children, 'Sales Chart')

  const errorRowTree = widgetRowReg.component({
    ...widgetRowInjected,
    useDisclosure: () => ({ expanded: true, setExpanded: () => {}, toggle: () => {} }),
    callId: 'c2',
    toolName: 'render_widget',
    phase: 'result',
    block: {
      kind: 'tool-result',
      seq: 6,
      time: 3,
      callId: 'c2',
      name: 'render_widget',
      args: makeArgs('Broken Chart'),
      call: null,
      content: [],
      isError: true,
      error: { name: 'ToolArgsError', code: 'TOOL_ARGS_INVALID', reason: 'widget_code must be non-empty' },
    },
  })
  assert.equal(errorRowTree.type, DisclosureRowSymbol)
  assert.equal(errorRowTree.props.running, false)
  assert.equal(errorRowTree.props.expandable, true)
  assert.equal(errorRowTree.props.title, '生成可视化组件失败')
  assert.equal(errorRowTree.props.children.props.children.props.children, 'widget_code must be non-empty')

  // Verify VisualizerTurnTail renders null for empty/missing turns and full-width sandbox iframes when present
  const missingTurnTail = turnTailReg.component({
    ...tailInjected,
    sessionId: 'sess-42',
    seq: 9,
    openFile: () => {},
    turn: undefined,
  })
  assert.equal(missingTurnTail, null)

  const emptyTail = turnTailReg.component({
    ...tailInjected,
    sessionId: 'sess-42',
    seq: 10,
    openFile: () => {},
    turn: { data: { get: () => [] } },
  })
  assert.equal(emptyTail, null)

  const populatedTail = turnTailReg.component({
    ...tailInjected,
    sessionId: 'sess-42',
    seq: 10,
    openFile: () => {},
    turn: {
      data: {
        get: (key) =>
          key === 'visualizer'
            ? [
                { id: 'w-1', turn: 2, title: 'Chart A', widget_code: '<svg id="a"></svg>' },
                { id: 'w-2', turn: 2, title: 'Chart B', widget_code: '<svg id="b"></svg>' },
              ]
            : undefined,
      },
    },
  })
  assert.equal(populatedTail.type, 'div')
  assert.equal(populatedTail.props.className, 'dsh-visualizer-turn-tail')
  assert.equal(populatedTail.props.children.length, 2)
  assert.equal(populatedTail.props.children[0].props.widgetId, 'w-1')
  assert.equal(populatedTail.props.children[0].props.home, '/home/tester')
  assert.equal(typeof populatedTail.props.children[0].props.sendPrompt, 'function')
  assert.equal(populatedTail.props.children[1].props.widgetId, 'w-2')

  const sandboxRendered = populatedTail.props.children[0].type(populatedTail.props.children[0].props)
  assert.equal(sandboxRendered.type, 'div')
  assert.equal(sandboxRendered.props.className, 'dsh-visualizer-widget-shell')
  assert.equal(sandboxRendered.props.children.type, 'iframe')
  assert.equal(sandboxRendered.props.children.props.sandbox, 'allow-scripts')
  assert.equal(sandboxRendered.props.children.props.title, 'Chart A')
  assert.ok(sandboxRendered.props.children.props.srcDoc.includes('<div id="root"></div>'))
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

test('visualizerDefinition handles null previous, reference stability, plugin aggregation, and legacy tool fallback without duplicates', async () => {
  const clientMod = await loadClientModulesForTest()
  const def = clientMod.visualizerDefinition

  // 1. Empty turn with previous === null returns null without throwing.
  const startTurn1 = { type: 'turn/start', seq: 1, time: 1000, data: { turn: 1 } }
  assert.deepEqual(def.match(startTurn1), { id: '1', role: 'start' })
  let state1 = def.start({ id: '1' }, { event: startTurn1 })
  assert.equal(def.buildLocationData({ id: '1', state: state1 }, 'turn', null), null)
  assert.equal(def.buildLocationData({ id: '1', state: state1 }, 'turn', undefined), null)

  // 2. Aggregating plugin:visualizer/widget events and preserving reference equality across rebuilds.
  const pluginEventA = {
    type: 'plugin:visualizer/widget',
    seq: 2,
    time: 1001,
    ignorable: true,
    data: { id: 'w-a', turn: 1, callId: 'call-a', title: 'Diagram A', widget_code: '<svg id="a"></svg>' },
  }
  const pluginEventB = {
    type: 'plugin:visualizer/widget',
    seq: 3,
    time: 1002,
    ignorable: true,
    data: { id: 'w-b', turn: 1, callId: 'call-b', title: 'Diagram B', widget_code: '<svg id="b"></svg>' },
  }
  assert.deepEqual(def.match(pluginEventA), { id: '1', role: 'update' })
  state1 = def.update({ id: '1', state: state1 }, { event: pluginEventA })

  const locTurn1First = def.buildLocationData({ id: '1', state: state1 }, 'turn', null)
  assert.ok(locTurn1First !== null)
  assert.equal(locTurn1First.kind, 'turn')
  assert.equal(locTurn1First.turn, 1)
  assert.equal(locTurn1First.key, 'visualizer')
  assert.equal(locTurn1First.value.length, 1)
  assert.equal(locTurn1First.value[0].id, 'w-a')

  // Re-invoking buildLocationData with previous returned value preserves strict reference equality.
  assert.equal(def.buildLocationData({ id: '1', state: state1 }, 'turn', locTurn1First), locTurn1First)

  // Duplicate plugin event id is ignored; second distinct widget updates location data.
  state1 = def.update({ id: '1', state: state1 }, { event: pluginEventA })
  assert.equal(def.buildLocationData({ id: '1', state: state1 }, 'turn', locTurn1First), locTurn1First)

  state1 = def.update({ id: '1', state: state1 }, { event: pluginEventB })
  const locTurn1Second = def.buildLocationData({ id: '1', state: state1 }, 'turn', locTurn1First)
  assert.notEqual(locTurn1Second, locTurn1First)
  assert.equal(locTurn1Second.value.length, 2)
  assert.equal(def.buildLocationData({ id: '1', state: state1 }, 'turn', locTurn1Second), locTurn1Second)

  // 3. Same callId having both plugin:visualizer/widget and tool/result never produces duplicates.
  const callAEvent = {
    type: 'tool/call',
    seq: 4,
    time: 1003,
    data: {
      turn: 1,
      step: 1,
      callId: 'call-a',
      name: 'render_widget',
      arguments: JSON.stringify({ title: 'Diagram A', widget_code: '<svg id="a"></svg>' }),
    },
  }
  const resultAEvent = {
    type: 'tool/result',
    seq: 5,
    time: 1004,
    surfaceOp: 'append',
    data: {
      turn: 1,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'call-a' },
      },
    },
  }
  assert.deepEqual(def.match(callAEvent), { id: '1', role: 'update' })
  assert.deepEqual(def.match(resultAEvent), { id: '1', role: 'update' })
  state1 = def.update({ id: '1', state: state1 }, { event: callAEvent })
  state1 = def.update({ id: '1', state: state1 }, { event: resultAEvent })
  assert.equal(state1.widgets.length, 2)
  assert.equal(state1.widgets.filter((w) => w.callId === 'call-a').length, 1)

  // 4. Legacy session fallback: only tool/call (render_widget) + tool/result (isError: false, surfaceOp: 'append').
  const startTurn2 = { type: 'turn/start', seq: 10, time: 2000, data: { turn: 2 } }
  let state2 = def.start({ id: '2' }, { event: startTurn2 })

  const legacyCall = {
    type: 'tool/call',
    seq: 11,
    time: 2001,
    data: {
      turn: 2,
      step: 1,
      callId: 'legacy-1',
      name: 'render_widget',
      arguments: JSON.stringify({ title: '  Legacy Revenue  ', widget_code: '<div>legacy</div>' }),
    },
  }
  const nonWidgetCall = {
    type: 'tool/call',
    seq: 12,
    time: 2002,
    data: {
      turn: 2,
      step: 1,
      callId: 'other-1',
      name: 'bash',
      arguments: JSON.stringify({ command: 'ls' }),
    },
  }
  const erroredCall = {
    type: 'tool/call',
    seq: 13,
    time: 2003,
    data: {
      turn: 2,
      step: 1,
      callId: 'legacy-err',
      name: 'render_widget',
      arguments: JSON.stringify({ title: 'Errored', widget_code: '<div>err</div>' }),
    },
  }
  const erroredResult = {
    type: 'tool/result',
    seq: 14,
    time: 2004,
    surfaceOp: 'append',
    data: {
      turn: 2,
      step: 1,
      message: {
        role: 'tool',
        isError: true,
        source: { callId: 'legacy-err' },
      },
    },
  }
  const nonAppendResult = {
    type: 'tool/result',
    seq: 15,
    time: 2005,
    surfaceOp: 'replace',
    data: {
      turn: 2,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'legacy-1' },
      },
    },
  }
  const legacyResult = {
    type: 'tool/result',
    seq: 16,
    time: 2006,
    surfaceOp: 'append',
    data: {
      turn: 2,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'legacy-1' },
      },
    },
  }

  state2 = def.update({ id: '2', state: state2 }, { event: legacyCall })
  state2 = def.update({ id: '2', state: state2 }, { event: nonWidgetCall })
  state2 = def.update({ id: '2', state: state2 }, { event: erroredCall })
  // Pending call alone must not produce location data yet.
  assert.equal(def.buildLocationData({ id: '2', state: state2 }, 'turn', null), null)

  // Errored tool/result and non-append surfaceOp must not produce widgets.
  state2 = def.update({ id: '2', state: state2 }, { event: erroredResult })
  assert.equal(def.match(nonAppendResult), null)
  assert.equal(state2.widgets.length, 0)

  // Matching append tool/result produces fallback widget.
  assert.deepEqual(def.match(legacyResult), { id: '2', role: 'update' })
  state2 = def.update({ id: '2', state: state2 }, { event: legacyResult })
  assert.equal(state2.widgets.length, 1)
  assert.deepEqual(state2.widgets[0], {
    id: 'call:legacy-1',
    turn: 2,
    callId: 'legacy-1',
    title: 'Legacy Revenue',
    widget_code: '<div>legacy</div>',
  })

  const locTurn2 = def.buildLocationData({ id: '2', state: state2 }, 'turn', null)
  assert.equal(locTurn2.kind, 'turn')
  assert.equal(locTurn2.turn, 2)
  assert.equal(locTurn2.value.length, 1)
  assert.equal(def.buildLocationData({ id: '2', state: state2 }, 'turn', locTurn2), locTurn2)

  // If authoritative plugin:visualizer/widget arrives after fallback for same callId, it replaces fallback cleanly without duplicating.
  const pluginOverrideForLegacy = {
    type: 'plugin:visualizer/widget',
    seq: 17,
    time: 2007,
    ignorable: true,
    data: {
      id: 'uuid-legacy-1',
      turn: 2,
      callId: 'legacy-1',
      title: 'Legacy Revenue',
      widget_code: '<div>legacy</div>',
      cwd: '/workspace/demo',
    },
  }
  state2 = def.update({ id: '2', state: state2 }, { event: pluginOverrideForLegacy })
  assert.equal(state2.widgets.length, 1)
  assert.equal(state2.widgets[0].id, 'uuid-legacy-1')
  assert.equal(state2.widgets[0].cwd, '/workspace/demo')
})
