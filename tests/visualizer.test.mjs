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

/**
 * Bundle `src/client/locales.ts` against a virtual `react` module whose hooks are
 * served by `globalThis.__visualizerTestHookHost`, so the hook can be exercised
 * without a DOM renderer.
 */
async function loadLocaleModuleForTest() {
  const result = await esbuild({
    stdin: {
      contents: `export * from './src/client/locales.ts';`,
      resolveDir: rootDir,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    plugins: [
      {
        name: 'test-virtual-react',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^react$/ }, () => ({
            path: 'react',
            namespace: 'test-virtual-react',
          }))
          pluginBuild.onLoad({ filter: /.*/, namespace: 'test-virtual-react' }, () => ({
            contents: `
              const host = () => {
                if (!globalThis.__visualizerTestHookHost) {
                  throw new Error('Missing hook host');
                }
                return globalThis.__visualizerTestHookHost;
              };
              export const useState = (init) => host().useState(init);
              export const useEffect = (fn, deps) => host().useEffect(fn, deps);
              export const useMemo = (fn, deps) => host().useMemo(fn, deps);
              export const useCallback = (fn, deps) => host().useCallback(fn, deps);
              export default { useState, useEffect, useMemo, useCallback };
            `,
            loader: 'js',
          }))
        },
      },
    ],
  })

  const dataUrl = `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text, 'utf8').toString('base64')}`
  return await import(dataUrl)
}

/** Minimal hook runtime emulating React's render/effect lifecycle for hook unit tests. */
function createHookHost() {
  const cells = []
  let cursor = 0
  let pendingEffects = []

  const depsEqual = (prev, next) => {
    if (!Array.isArray(next) || !Array.isArray(prev)) return false
    if (prev.length !== next.length) return false
    for (let i = 0; i < next.length; i += 1) {
      if (!Object.is(prev[i], next[i])) return false
    }
    return true
  }

  const host = {
    beginRender() {
      cursor = 0
      pendingEffects = []
    },
    flushEffects() {
      const queue = pendingEffects
      pendingEffects = []
      for (const entry of queue) {
        const cell = cells[entry.index]
        if (cell && typeof cell.cleanup === 'function') cell.cleanup()
        const cleanup = entry.fn()
        cells[entry.index] = {
          deps: entry.deps,
          cleanup: typeof cleanup === 'function' ? cleanup : undefined,
        }
      }
    },
    useState(init) {
      const index = cursor++
      if (index >= cells.length) {
        cells[index] = { value: typeof init === 'function' ? init() : init }
      }
      const cell = cells[index]
      const setState = (updater) => {
        cell.value = typeof updater === 'function' ? updater(cell.value) : updater
      }
      return [cell.value, setState]
    },
    useMemo(fn, deps) {
      const index = cursor++
      const cell = cells[index]
      if (!cell || !depsEqual(cell.deps, deps)) {
        cells[index] = { value: fn(), deps }
      }
      return cells[index].value
    },
    useCallback(fn, deps) {
      return host.useMemo(() => fn, deps)
    },
    useEffect(fn, deps) {
      const index = cursor++
      const cell = cells[index]
      if (!cell || !depsEqual(cell.deps, deps)) {
        pendingEffects.push({ index, fn, deps })
      }
    },
  }

  return host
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

test('Host bundled SkillProvider parses assets and disposes cleanly', async () => {
  const hostMod = await import(new URL('../lib/index.js', import.meta.url).href)
  const providers = new Map()
  const providerDisposers = []
  const registeredTools = []

  hostMod.apply({
    tools: {
      register(def) {
        registeredTools.push(def)
        return () => {}
      },
    },
    skills: {
      registerProvider(create) {
        const lifecycle = new AbortController()
        const provider = create({ signal: lifecycle.signal, invalidate() {} })
        providers.set(provider.name, provider)
        const dispose = () => {
          providers.delete(provider.name)
          lifecycle.abort(new Error('disposed'))
        }
        providerDisposers.push(dispose)
        return dispose
      },
    },
  })

  assert.equal(registeredTools.length, 2)
  assert.equal(providers.size, 1)
  const provider = providers.get('dsh-plugin-visualizer')
  assert.ok(provider)
  assert.equal(provider.name, 'dsh-plugin-visualizer')

  const candidates = await provider.list()
  assert.equal(candidates.length, 1)
  const candidate = candidates[0]
  const rawSkill = await readFile(resolve(rootDir, 'assets/visualizer.skill.md'), 'utf8')
  const parsedSource = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(rawSkill)
  assert.ok(parsedSource)
  const expectedName = /^name:\s*(.+)$/m.exec(parsedSource[1])?.[1]?.trim()
  const expectedDescription = /^description:\s*(.+)$/m.exec(parsedSource[1])?.[1]?.trim()
  const expectedBody = parsedSource[2].trim()

  assert.equal(candidate.name, 'visualizer')
  assert.equal(candidate.name, expectedName)
  assert.equal(candidate.description, expectedDescription)
  assert.equal(candidate.provider, 'dsh-plugin-visualizer')
  assert.equal(candidate.source, 'bundled')
  assert.equal(candidate.rank, 600)
  assert.deepEqual({ ...candidate.invocation }, { modelInvocable: true, userInvocable: true })
  assert.deepEqual(candidate.resourceBase, {
    kind: 'directory',
    path: fileURLToPath(new URL('../assets/', import.meta.url)),
  })
  assert.ok(candidate.locator instanceof URL)
  assert.equal(fileURLToPath(candidate.locator), resolve(rootDir, 'assets/visualizer.skill.md'))

  const definition = await provider.get(candidate, { signal: new AbortController().signal })
  assert.equal(definition.name, expectedName)
  assert.equal(definition.description, expectedDescription)
  assert.equal(definition.provider, 'dsh-plugin-visualizer')
  assert.equal(definition.source, 'bundled')
  assert.equal(definition.content, expectedBody)
  assert.ok(!definition.content.includes('name: visualizer'))

  const aborted = new AbortController()
  aborted.abort()
  await assert.rejects(() => provider.get(candidate, { signal: aborted.signal }), { name: 'AbortError' })

  assert.equal(providerDisposers.length, 1)
  providerDisposers[0]()
  assert.equal(providers.size, 0)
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
    skills: {
      registerProvider() {
        return () => {}
      },
    },
  }

  hostMod.apply(mockCtx)
  assert.equal(hostMod.name, 'dsh-plugin-visualizer')
  assert.deepEqual([...hostMod.inject], ['tools', 'skills'])
  assert.equal(registered.length, 2)

  const readMe = registered.find((t) => t.name === 'visualizer_read_me')
  const renderWidget = registered.find((t) => t.name === 'render_widget')
  assert.ok(readMe && renderWidget)
  assert.match(readMe.description, /responsive layout rules/)
  assert.match(renderWidget.description, /responsive layout rules/)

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
    skills: {
      registerProvider() {
        return () => {}
      },
    },
  })
  const readMe = registeredTools.find((t) => t.name === 'visualizer_read_me')
  const renderWidget = registeredTools.find((t) => t.name === 'render_widget')
  assert.ok(readMe && renderWidget)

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

  await readMe.execute(
    { modules: ['chart'] },
    { signal: new AbortController().signal, agent: { session: mockSessionWithOpenTurn } },
  )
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
    skills: {
      registerProvider() {
        return () => {}
      },
    },
  })
  const agentReadMe = agentTools.find((t) => t.name === 'visualizer_read_me')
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
  await agentReadMe.execute(
    { modules: ['diagram'] },
    { signal: new AbortController().signal, agent: { session: closedMockSession } },
  )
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

test('Host render_widget enforces a successful visualizer_read_me per session', async (t) => {
  const hostMod = await import(new URL('../lib/index.js', import.meta.url).href)
  const setup = () => {
    const tools = []
    hostMod.apply({
      tools: {
        register(def) {
          tools.push(def)
          return () => {}
        },
      },
      skills: {
        registerProvider() {
          return () => {}
        },
      },
    })
    return {
      readMe: tools.find((tool) => tool.name === 'visualizer_read_me'),
      renderWidget: tools.find((tool) => tool.name === 'render_widget'),
    }
  }
  const execFor = (session) => ({ signal: new AbortController().signal, agent: { session } })
  const widgetArgs = { title: 'Guarded Diagram', widget_code: '<svg viewBox="0 0 10 10"></svg>' }

  const unread = setup()
  const unreadAppended = []
  const unreadSession = {
    append(type, data) {
      unreadAppended.push({ type, data })
    },
  }
  await assert.rejects(
    () => unread.renderWidget.execute(widgetArgs, execFor(unreadSession)),
    (error) => {
      assert.ok(error instanceof ToolArgsError)
      assert.match(error.message, /Call `visualizer_read_me` with all applicable modules/)
      return true
    },
  )
  assert.equal(unreadAppended.length, 0)

  const sameSession = setup()
  const sameSessionAppended = []
  const session = {
    append(type, data) {
      sameSessionAppended.push({ type, data })
    },
  }
  await sameSession.readMe.execute({ modules: ['diagram'] }, execFor(session))
  assert.deepEqual(await sameSession.renderWidget.execute(widgetArgs, execFor(session)), {
    ok: true,
    title: 'Guarded Diagram',
  })
  assert.equal(sameSessionAppended.length, 1)
  assert.equal(sameSessionAppended[0].type, 'plugin:visualizer/widget')

  const withoutSession = setup()
  assert.deepEqual(
    await withoutSession.renderWidget.execute(widgetArgs, { signal: new AbortController().signal }),
    { ok: true, title: 'Guarded Diagram' },
  )

  const reloadCases = [
    {
      name: 'Native successful call is accepted (real DSH message.source.callId)',
      accepted: true,
      events: [
        { type: 'tool/call', data: { name: 'visualizer_read_me', callId: 'native-ok' } },
        {
          type: 'tool/result',
          data: {
            message: {
              role: 'tool',
              source: { kind: 'tool', callId: 'native-ok' },
              toolCallId: 'native-ok',
              isError: false,
            },
          },
        },
      ],
    },
    {
      name: 'Native failed call is rejected (real DSH message.source.callId)',
      accepted: false,
      events: [
        { type: 'tool/call', data: { name: 'visualizer_read_me', callId: 'native-error' } },
        {
          type: 'tool/result',
          data: {
            message: {
              role: 'tool',
              source: { kind: 'tool', callId: 'native-error' },
              toolCallId: 'native-error',
              isError: true,
            },
          },
        },
      ],
    },
    {
      name: 'Native successful call is accepted (message.toolCallId without source)',
      accepted: true,
      events: [
        { type: 'tool/call', data: { name: 'visualizer_read_me', callId: 'tool-call-id-only' } },
        {
          type: 'tool/result',
          data: {
            message: {
              role: 'tool',
              toolCallId: 'tool-call-id-only',
              isError: false,
            },
          },
        },
      ],
    },
    {
      name: 'PTC successful dispatch is accepted',
      accepted: true,
      events: [
        { type: 'tool/ptc-dispatch', data: { name: 'visualizer_read_me', isError: false } },
      ],
    },
    {
      name: 'PTC failed dispatch is rejected',
      accepted: false,
      events: [
        { type: 'tool/ptc-dispatch', data: { name: 'visualizer_read_me', isError: true } },
      ],
    },
  ]

  for (const reloadCase of reloadCases) {
    await t.test(reloadCase.name, async () => {
      const reloaded = setup()
      const appended = []
      const reloadedSession = {
        snapshotEvents() {
          return reloadCase.events
        },
        append(type, data) {
          appended.push({ type, data })
        },
      }
      const execute = () => reloaded.renderWidget.execute(widgetArgs, execFor(reloadedSession))
      if (reloadCase.accepted) {
        assert.deepEqual(await execute(), { ok: true, title: 'Guarded Diagram' })
        assert.equal(appended.length, 1)
      } else {
        await assert.rejects(execute, ToolArgsError)
        assert.equal(appended.length, 0)
      }
    })
  }
})

test('Client bundle registers chat node renderer, compact status row, and conversation event definition', async () => {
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
        const setupResult = setup()
        const disposers = typeof setupResult === 'function' ? [setupResult] : setupResult
        for (const dispose of disposers) {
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
  assert.equal(registeredEventDefinitions[0].kind, 'visualizer-widget')
  assert.equal(registeredEventDefinitions[0].target, 'chat')
  assert.equal(registeredLocaleDicts.length, 1)
  assert.equal(registeredLocaleDicts[0].ns, 'visualizer')
  assert.deepEqual(injectedSlots, ['conversation.chat.node', 'tool.call.toolview'])
  assert.equal(slotRegistrations.length, 3)

  const chatNodeReg = slotRegistrations.find((r) => r.opts.name === 'conversation.chat.node')
  const guideReg = slotRegistrations.find((r) => r.opts.key === 'visualizer_read_me')
  const widgetRowReg = slotRegistrations.find((r) => r.opts.key === 'render_widget')
  assert.ok(chatNodeReg && guideReg && widgetRowReg)
  assert.equal(chatNodeReg.opts.key, 'visualizer-widget')

  const nodeInjected = chatNodeReg.opts.inject('sess-42')
  assert.equal(nodeInjected.visualizerHome, '/home/tester')
  assert.ok(nodeInjected.visualizerLocale && typeof nodeInjected.visualizerLocale.bind === 'function')
  assert.equal('home' in nodeInjected, false)
  assert.equal('sendPrompt' in nodeInjected, false)
  assert.equal('localeService' in nodeInjected, false)
  await nodeInjected.visualizerSendPrompt('Analyze bottleneck')
  assert.deepEqual(sentPrompts, [{ sessionId: 'sess-42', text: 'Analyze bottleneck' }])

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
      error: { name: 'ToolArgsError', code: 'INVALID_ARGS', reason: 'widget_code must be non-empty' },
    },
  })
  assert.equal(errorRowTree.type, DisclosureRowSymbol)
  assert.equal(errorRowTree.props.running, false)
  assert.equal(errorRowTree.props.expandable, true)
  assert.equal(errorRowTree.props.title, '生成可视化组件失败')
  assert.equal(errorRowTree.props.children.props.children.props.children, 'widget_code must be non-empty')

  // Verify VisualizerChatNode rejects invalid records and renders one full-width sandbox iframe.
  const missingChatNode = chatNodeReg.component({
    ...nodeInjected,
    sessionId: 'sess-42',
    node: undefined,
  })
  assert.equal(missingChatNode, null)

  const invalidChatNode = chatNodeReg.component({
    ...nodeInjected,
    sessionId: 'sess-42',
    node: { kind: 'visualizer-widget', data: { id: 'bad', title: '', widget_code: '' } },
  })
  assert.equal(invalidChatNode, null)

  const chatNodeTree = chatNodeReg.component({
    ...nodeInjected,
    sessionId: 'sess-42',
    cwd: '/props/cwd',
    useSessions: (selector) => selector({ byId: { 'sess-42': { cwd: '/store/cwd' } } }),
    node: {
      kind: 'visualizer-widget',
      data: {
        id: 'w-1',
        turn: 2,
        title: 'Chart A',
        widget_code: '<svg id="a"></svg>',
        cwd: '/record/cwd',
      },
    },
  })
  assert.equal(chatNodeTree.type, 'div')
  assert.equal(chatNodeTree.props.className, 'dsh-visualizer-chat-node')
  assert.equal(chatNodeTree.props.children.props.widgetId, 'w-1')
  assert.equal(chatNodeTree.props.children.props.phase, 'result')
  assert.equal(chatNodeTree.props.children.props.cwd, '/record/cwd')
  assert.equal(chatNodeTree.props.children.props.home, '/home/tester')
  assert.equal(typeof chatNodeTree.props.children.props.sendPrompt, 'function')

  const sandboxRendered = chatNodeTree.props.children.type(chatNodeTree.props.children.props)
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
  const appendedScripts = []
  const createdObjectUrls = []
  const revokedObjectUrls = []
  let objectUrlSeq = 0
  let rootHeight = 140

  const makeScriptElement = () => ({
    type: '',
    src: '',
    textContent: null,
    onload: null,
    onerror: null,
    attributes: {},
    setAttribute(key, value) {
      this.attributes[key] = value
    },
  })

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
    getBoundingClientRect: () => ({ height: rootHeight }),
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
        appendChild(el) {
          appendedScripts.push(el)
          return el
        },
      },
      createElement: (tag) => (tag === 'script' ? makeScriptElement() : {}),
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
    URL: {
      createObjectURL: (blob) => {
        const url = `blob:mock-${++objectUrlSeq}`
        createdObjectUrls.push({ url, blob })
        return url
      },
      revokeObjectURL: (url) => {
        revokedObjectUrls.push(url)
      },
    },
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

  // Inline <script type="module"> must mount as a Blob URL module (inline modules never fire `load`).
  const moduleCode = 'import * as d3 from "https://esm.sh/d3@7"; window.__d3 = d3;'
  const secondCode = 'window.__secondInlineRan = true;'
  msgHandlers[0]({
    source: parentWindow,
    data: {
      type: 'widget:render',
      frameId: 'test-frame',
      mode: 'final',
      markup: '<div id="chart"></div>',
      externalScripts: [],
      inlineScripts: [
        { kind: 'inline', isModule: true, code: moduleCode },
        { kind: 'inline', isModule: false, code: secondCode },
      ],
    },
  })

  assert.equal(appendedScripts.length, 1, 'module script must be mounted first')
  const moduleEl = appendedScripts[0]
  assert.equal(moduleEl.type, 'module')
  assert.ok(moduleEl.src.startsWith('blob:'), `expected blob: src, got ${moduleEl.src}`)
  assert.equal(moduleEl.textContent, null, 'module code must not be written to textContent')
  assert.equal(createdObjectUrls.length, 1)
  assert.equal(createdObjectUrls[0].url, moduleEl.src)
  assert.equal(createdObjectUrls[0].blob.type, 'text/javascript')
  assert.equal(await createdObjectUrls[0].blob.text(), moduleCode)
  assert.deepEqual(revokedObjectUrls, [])

  // The execution chain stays suspended until `load` fires (no hang-free shortcut).
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(appendedScripts.length, 1, 'second inline script must not run before module onload')

  rootHeight = 260
  moduleEl.onload()

  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.deepEqual(revokedObjectUrls, [moduleEl.src], 'blob URL must be revoked on load')
  assert.equal(appendedScripts.length, 2, 'second inline script must run after module onload')
  assert.equal(appendedScripts[1].textContent, secondCode)
  assert.equal(appendedScripts[1].src, '')
  const resizeMessages = parentPosted.filter((m) => m.type === 'widget:resize')
  assert.equal(resizeMessages[resizeMessages.length - 1].height, 260)

  // widget:ping re-handshake only answers trusted parent + matching frameId.
  const readyCountBeforePing = parentPosted.filter((m) => m.type === 'widget:ready').length
  msgHandlers[0]({ source: {}, data: { type: 'widget:ping', frameId: 'test-frame' } })
  msgHandlers[0]({ source: parentWindow, data: { type: 'widget:ping', frameId: 'other-frame' } })
  assert.equal(
    parentPosted.filter((m) => m.type === 'widget:ready').length,
    readyCountBeforePing,
    'forged source or mismatched frameId must not trigger a widget:ready reply',
  )

  msgHandlers[0]({ source: parentWindow, data: { type: 'widget:ping', frameId: 'test-frame' } })
  const readyMessages = parentPosted.filter((m) => m.type === 'widget:ready')
  assert.equal(readyMessages.length, readyCountBeforePing + 1)
  assert.deepEqual({ ...readyMessages[readyMessages.length - 1] }, {
    type: 'widget:ready',
    frameId: 'test-frame',
  })
})

test('visualizerDefinition projects chat nodes through plugin lifecycle and legacy tool fallback', async () => {
  const clientMod = await loadClientModulesForTest()
  const def = clientMod.visualizerDefinition

  assert.equal(clientMod.VISUALIZER_NODE_KIND, 'visualizer-widget')
  assert.equal(def.kind, 'visualizer-widget')
  assert.equal(def.target, 'chat')

  const contextFor = (id, state, overrides = {}) => ({
    key: `view:${id}`,
    id,
    state,
    matches: [],
    ...overrides,
  })

  // 1. A standalone plugin event starts one widget node and builds the exact chat view contract.
  const directRecord = {
    id: 'w-direct',
    turn: 1,
    title: 'Direct Diagram',
    widget_code: '<svg id="direct"></svg>',
  }
  const directEvent = {
    type: 'plugin:visualizer/widget',
    seq: 2,
    time: 1001,
    ignorable: true,
    data: directRecord,
  }
  assert.deepEqual(def.match(directEvent), { id: 'w-direct', role: 'start' })
  const directState = def.start({ id: 'w-direct' }, { event: directEvent })
  assert.deepEqual(directState, {
    id: 'w-direct',
    anchorSeq: 2,
    record: directRecord,
  })

  const startLocation = { kind: 'turn', turn: 1 }
  const directNode = def.buildViewNode(contextFor('w-direct', directState, {
    start: { event: directEvent, location: startLocation },
    matches: [{ event: directEvent, location: { kind: 'fallback' } }],
  }))
  assert.deepEqual(directNode, {
    key: 'view:w-direct',
    kind: 'visualizer-widget',
    id: 'w-direct',
    target: 'chat',
    anchorSeq: 2,
    location: startLocation,
    visibility: 'visible',
    groupTree: 'turn',
    data: directRecord,
  })

  const matchLocation = { kind: 'step', step: 1 }
  assert.equal(
    def.buildViewNode(contextFor('w-direct', directState, {
      matches: [{ event: directEvent, location: matchLocation }],
    })).location,
    matchLocation,
  )
  assert.deepEqual(
    def.buildViewNode(contextFor('w-direct', directState)).location,
    { kind: 'unresolved' },
  )
  assert.equal(
    def.match({ ...directEvent, data: { id: 'bad', title: '', widget_code: '' } }),
    null,
  )

  // 2. Full lifecycle: tool/call -> authoritative plugin event -> tool/result.
  const sharedCall = {
    type: 'tool/call',
    seq: 10,
    time: 2000,
    data: {
      turn: 2,
      step: 1,
      callId: 'shared-call',
      name: 'render_widget',
      arguments: JSON.stringify({ title: 'Pending Shared', widget_code: '<div>pending</div>' }),
    },
  }
  assert.deepEqual(def.match(sharedCall), { id: 'call:shared-call', role: 'start' })
  let sharedState = def.start({ id: 'call:shared-call' }, { event: sharedCall })
  assert.equal(sharedState.anchorSeq, 10)
  assert.deepEqual(sharedState.pending, { title: 'Pending Shared', widget_code: '<div>pending</div>' })
  assert.equal(def.buildViewNode(contextFor('call:shared-call', sharedState)), null)

  const sharedPluginEvent = {
    type: 'plugin:visualizer/widget',
    seq: 11,
    time: 2001,
    ignorable: true,
    data: {
      id: 'w-shared',
      turn: 2,
      callId: 'shared-call',
      title: 'Shared Diagram',
      widget_code: '<svg id="shared"></svg>',
      cwd: '/workspace/shared',
    },
  }
  assert.deepEqual(def.match(sharedPluginEvent), { id: 'call:shared-call', role: 'start' })
  const pluginStartedState = def.start({ id: 'call:shared-call' }, { event: sharedPluginEvent })
  assert.equal(pluginStartedState.callId, 'shared-call')
  assert.equal(pluginStartedState.record, sharedPluginEvent.data)

  sharedState = def.update(
    { id: 'call:shared-call', state: sharedState },
    { event: sharedPluginEvent },
  )
  assert.equal(sharedState.record, sharedPluginEvent.data)
  assert.equal(sharedState.anchorSeq, 11)

  const sharedResult = {
    type: 'tool/result',
    seq: 12,
    time: 2002,
    surfaceOp: 'append',
    data: {
      turn: 2,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'shared-call' },
      },
    },
  }
  assert.deepEqual(def.match(sharedResult), { id: 'call:shared-call', role: 'update' })
  const stateBeforeSharedResult = sharedState
  sharedState = def.update(
    { id: 'call:shared-call', state: sharedState },
    { event: sharedResult },
  )
  assert.equal(sharedState, stateBeforeSharedResult)

  const sharedNode = def.buildViewNode(contextFor('call:shared-call', sharedState))
  assert.equal(sharedNode.kind, 'visualizer-widget')
  assert.equal(sharedNode.target, 'chat')
  assert.equal(sharedNode.groupTree, 'turn')
  assert.equal(sharedNode.anchorSeq, 11)
  assert.equal(sharedNode.data, sharedPluginEvent.data)
  assert.ok(sharedCall.seq < sharedNode.anchorSeq && sharedNode.anchorSeq < sharedResult.seq)

  // 3. Legacy sessions with only tool/call + tool/result promote pending arguments once.
  const legacyCall = {
    type: 'tool/call',
    seq: 20,
    time: 3000,
    data: {
      turn: 3,
      step: 1,
      callId: 'legacy-1',
      name: 'render_widget',
      arguments: JSON.stringify({ title: '  Legacy Revenue  ', widget_code: '<div>legacy</div>' }),
    },
  }
  let legacyState = def.start({ id: 'call:legacy-1' }, { event: legacyCall })
  assert.equal(def.buildViewNode(contextFor('call:legacy-1', legacyState)), null)

  const nonWidgetCall = {
    type: 'tool/call',
    seq: 21,
    time: 3001,
    data: { callId: 'other-1', name: 'bash', arguments: '{"command":"ls"}' },
  }
  assert.equal(def.match(nonWidgetCall), null)
  assert.equal(def.match({ ...sharedCall, data: { ...sharedCall.data, callId: '' } }), null)

  const nonAppendResult = {
    type: 'tool/result',
    seq: 22,
    time: 3002,
    surfaceOp: 'replace',
    data: {
      turn: 3,
      message: { isError: false, source: { callId: 'legacy-1' } },
    },
  }
  assert.equal(def.match(nonAppendResult), null)

  const erroredLegacyResult = {
    type: 'tool/result',
    seq: 23,
    time: 3003,
    surfaceOp: 'append',
    data: {
      turn: 3,
      message: { isError: true, source: { callId: 'legacy-1' } },
    },
  }
  legacyState = def.update(
    { id: 'call:legacy-1', state: legacyState },
    { event: erroredLegacyResult },
  )
  assert.equal(legacyState.record, undefined)
  assert.equal(def.buildViewNode(contextFor('call:legacy-1', legacyState)), null)

  const legacyResult = {
    type: 'tool/result',
    seq: 24,
    time: 3004,
    surfaceOp: 'append',
    data: {
      turn: 3,
      step: 1,
      message: {
        role: 'tool',
        isError: false,
        source: { callId: 'legacy-1' },
      },
    },
  }
  assert.deepEqual(def.match(legacyResult), { id: 'call:legacy-1', role: 'update' })
  legacyState = def.update(
    { id: 'call:legacy-1', state: legacyState },
    { event: legacyResult },
  )
  assert.deepEqual(legacyState.record, {
    id: 'call:legacy-1',
    turn: 3,
    callId: 'legacy-1',
    title: 'Legacy Revenue',
    widget_code: '<div>legacy</div>',
  })
  assert.equal(legacyState.anchorSeq, 24)

  const legacyNode = def.buildViewNode(contextFor('call:legacy-1', legacyState))
  assert.equal(legacyNode.anchorSeq, legacyResult.seq)
  assert.equal(legacyNode.data, legacyState.record)
  assert.ok(legacyNode.anchorSeq > sharedNode.anchorSeq)
  assert.equal(
    def.update({ id: 'call:legacy-1', state: legacyState }, { event: legacyResult }),
    legacyState,
  )

  // Results without a matching start are still matched by id; the engine ignores their orphan update.
  assert.deepEqual(
    def.match({
      type: 'tool/result',
      seq: 25,
      time: 3005,
      data: { message: { source: { callId: 'orphan-call' } } },
    }),
    { id: 'call:orphan-call', role: 'update' },
  )
})

test('Local image proxy enforces the image MIME allowlist and rejects NUL paths', async () => {
  const clientMod = await loadClientModulesForTest()

  // 1. isAllowedImageMimeType allowlist + normalization
  assert.ok(clientMod.ALLOWED_IMAGE_MIME_TYPES instanceof Set)
  for (const allowed of [
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/svg+xml',
  ]) {
    assert.equal(clientMod.isAllowedImageMimeType(allowed), true, `${allowed} must be allowed`)
  }
  assert.equal(clientMod.isAllowedImageMimeType('image/svg+xml; charset=utf-8'), true)
  assert.equal(clientMod.isAllowedImageMimeType('  IMAGE/PNG  '), true)
  assert.equal(clientMod.isAllowedImageMimeType('image/png;charset=utf-8'), true)
  for (const denied of [
    'text/plain',
    'text/html',
    'application/octet-stream',
    'application/json',
    'text/plain; charset=utf-8',
    '',
    'image',
    'notimage/png',
  ]) {
    assert.equal(clientMod.isAllowedImageMimeType(denied), false, `${denied} must be denied`)
  }

  // 2. resolveLocalAssetPath rejects NUL bytes in the raw ref or resolved path
  assert.equal(clientMod.resolveLocalAssetPath('./a\0b.png', '/workspace'), null)
  assert.equal(clientMod.resolveLocalAssetPath('/tmp/evil\0.png'), null)
  assert.equal(clientMod.resolveLocalAssetPath('file:///tmp/evil\0.png'), null)
  assert.equal(clientMod.resolveLocalAssetPath('~/pic\0.png', '/workspace', '/home/alice'), null)
  assert.equal(clientMod.resolveLocalAssetPath('./chart.png', '/work\0space'), null)
  // Existing resolution behavior must stay intact.
  assert.equal(
    clientMod.resolveLocalAssetPath('./figures/chart.png', 'C:\\repo\\sub'),
    'C:\\repo\\sub\\figures\\chart.png',
  )
  assert.equal(clientMod.resolveLocalAssetPath('/tmp/bg.webp'), '/tmp/bg.webp')

  // 3. fetchLocalWorkspaceImages only forwards allowlisted image bytes
  const originalFetch = globalThis.fetch
  const makeResponse = (contentType, blobType) => ({
    ok: true,
    status: 200,
    headers: {
      get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null),
    },
    blob: async () => ({
      type: blobType,
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    }),
  })

  const runCase = async (contentType, blobType) => {
    const loaded = []
    globalThis.fetch = async () => makeResponse(contentType, blobType)
    try {
      await clientMod.fetchLocalWorkspaceImages('<img src="./chart.png" />', {
        cwd: '/workspace',
        signal: new AbortController().signal,
        onAssetLoaded: (asset) => loaded.push(asset),
      })
    } finally {
      globalThis.fetch = originalFetch
    }
    return loaded
  }

  // Allowed types trigger onAssetLoaded with the normalized MIME.
  const pngLoaded = await runCase('image/png', 'image/png')
  assert.equal(pngLoaded.length, 1)
  assert.equal(pngLoaded[0].rawPath, './chart.png')
  assert.equal(pngLoaded[0].absPath, '/workspace/chart.png')
  assert.equal(pngLoaded[0].mimeType, 'image/png')
  assert.equal(pngLoaded[0].buffer.byteLength, 4)

  const svgLoaded = await runCase('image/svg+xml; charset=utf-8', 'image/svg+xml')
  assert.equal(svgLoaded.length, 1)
  assert.equal(svgLoaded[0].mimeType, 'image/svg+xml')

  // Header-less response whose blob.type is an allowed image still passes.
  const blobOnlyLoaded = await runCase(null, 'image/webp')
  assert.equal(blobOnlyLoaded.length, 1)
  assert.equal(blobOnlyLoaded[0].mimeType, 'image/webp')

  // Non-image content types are blocked before/after body read; onAssetLoaded never fires.
  for (const [header, blob] of [
    ['text/plain', 'text/plain'],
    ['text/html', 'text/html'],
    ['application/octet-stream', 'application/octet-stream'],
    ['text/plain; charset=utf-8', 'text/plain'],
    [null, ''],
    ['', ''],
  ]) {
    const blocked = await runCase(header, blob)
    assert.equal(blocked.length, 0, `content-type=${String(header)} blob=${String(blob)} must be blocked`)
  }
})

test('useVisualizerTranslator caches bind() and refreshes t identity on locale change', async () => {
  const localeMod = await loadLocaleModuleForTest()
  const host = createHookHost()
  globalThis.__visualizerTestHookHost = host

  try {
    let active = 'en'
    const dicts = {
      en: { 'widget.done': 'Generated visualization' },
      zh: { 'widget.done': '已生成可视化组件' },
    }
    const listeners = new Set()
    let bindCalls = 0
    let subscribeCalls = 0

    const localeService = {
      bind(ns) {
        bindCalls += 1
        // Mirrors DSH: a stable per-namespace function reading the latest snapshot/dict.
        return (key) => (ns === 'visualizer' ? (dicts[active][key] ?? key) : key)
      },
      subscribe(listener) {
        subscribeCalls += 1
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      getSnapshot() {
        return { active, revision: 0 }
      },
    }

    const render = () => {
      host.beginRender()
      const t = localeMod.useVisualizerTranslator(localeService)
      host.flushEffects()
      return t
    }

    const t1 = render()
    assert.equal(bindCalls, 1, 'bind() is called once per render, not per t(key)')
    assert.equal(subscribeCalls, 1)
    assert.equal(t1('widget.done'), 'Generated visualization')

    // Repeated t(key) calls must not re-trigger bind().
    t1('widget.done')
    t1('widget.done')
    t1('guide.done')
    assert.equal(bindCalls, 1)

    // A re-render without a locale change keeps the same bound function and t identity.
    const t2 = render()
    assert.equal(t2, t1)
    assert.equal(bindCalls, 1)

    // Language switch notifies subscribers -> revision bumps -> t identity refreshes.
    active = 'zh'
    for (const listener of [...listeners]) listener()
    const t3 = render()
    assert.notEqual(t3, t1, 't identity must change after a locale revision bump')
    assert.equal(t3('widget.done'), '已生成可视化组件')
    assert.equal(bindCalls, 1, 'bind() stays cached across locale changes')
    assert.equal(subscribeCalls, 1, 'subscribe effect is not re-registered')
  } finally {
    delete globalThis.__visualizerTestHookHost
  }
})
