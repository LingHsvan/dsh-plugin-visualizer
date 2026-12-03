# DSH Desktop 内联可视化扩展能力只读架构调研

- 调研日期：2026-12-03
- 调研仓库：`C:\Study\deepseek-harness`
- 调研性质：只读代码检索与架构追踪，未修改 DSH 仓库文件
- 目标能力：侧载或插件方式为 DSH Desktop 增加内联 HTML/SVG/Chart.js/D3 沙箱组件、流式更新、主题同步、`sendPrompt()` 回填追问和本地工作区图片路径重写

## 能力结论

| 能力 | 当前仓库现状 |
| --- | --- |
| Desktop 壳与前端 | Electron + React，运行完整 DSH Web Client |
| 前后端业务通信 | HTTP unary RPC + WebSocket 流；Electron IPC 仅承载桌面桥接与生命周期 |
| 外部后端 Tool | 支持，Host Cordis 插件通过 `ctx.tools.register()` 注册 |
| 外部前端 UI | 支持，`dsh.client` 浏览器半边可注册现有 Slots |
| 外部 Tool Card | 支持，`tool.call.toolview` 按工具名 keyed |
| 外部 Markdown 代码块渲染器 | 支持，`conversation.chat.markdown.fence` 按语言 keyed，支持 `streaming` |
| 外部自定义聊天节点 | 支持，`ConversationNodeDefinition` + `conversation.chat.node` keyed renderer |
| Artifact/Canvas/Widget 原语 | 未找到 |
| 内联 HTML/SVG 可视化 | 未找到现成内联 Artifact 组件 |
| 右侧 HTML Preview | 支持，但位于 Sidebar，不是对话内联 |
| Tool 参数流 | 支持 `tool-call-delta` 与 `PartialArguments` |
| Tool 结果流 | 未找到通用流式 tool result；`tool/result` 是最终结果 |
| iframe 主题同步 | Desktop 有 `prefers-color-scheme` 镜像；未找到 DSH token 或 `postMessage` 主题桥 |
| iframe `window.sendPrompt()` | 未找到对应产品 API 或聊天 iframe message listener |
| 本地图片路径重写 | 支持 settled Markdown；通过认证的 `/api/file` 加载 |
| 全局 CSP | 主 Web 页面未配置全局 CSP |
| 外部 CDN | CSP 层未禁止；仍受 CORS、HTTPS/mixed-content 与 CDN 响应头约束 |

## 1. Desktop 架构与前后端通信

### 1.1 壳子与前端框架

Desktop 是 Electron 44 壳，前端是 React 18。Desktop 并非另一套独立 UI，而是启动完整的 DSH Web Client。

- Desktop 主进程入口：`apps/desktop/src/main.ts`
- Desktop Host 子进程入口：`apps/desktop-host/src/index.ts`
- Web 前端入口：`apps/web/src/main.ts`
- Desktop 构建配置：`apps/desktop/tsdown.config.ts`
- Electron Builder 配置：`apps/desktop/electron-builder.config.mjs`
- Web Vite 配置：`apps/web/vite.config.ts`

Electron 的 `BrowserWindow` 明确设置了：

- `nodeIntegration: false`
- `contextIsolation: true`
- `sandbox: true`
- `webSecurity: true`

源码：`apps/desktop/src/main.ts:264-296`

```ts
const window = new BrowserWindow({
  webPreferences: {
    preload,
    nodeIntegration: false,
    contextIsolation: true,
    sandbox: true,
    webSecurity: true,
    webviewTag: primary,
    devTools: true,
  },
})
```

### 1.2 应用加载拓扑

Electron 启动一个 Node-mode Host 子进程。Host 启动共享 profile runner，使用 `desktop` profile，并让 Web Host 监听 `127.0.0.1` 的随机端口。

证据：`apps/desktop-host/src/index.ts:19-46`

```ts
const application = runProfile({
  profile: 'desktop',
  resolvedProfile: { profile, installAnchor },
  patchFiles: [],
  args: ['--no-open', '--host', '127.0.0.1', '--port', '0'],
})
```

Electron 主窗口加载 `dsh-app://app/`。`dsh-app` scheme 注册为 standard、secure、支持 Fetch、CORS、stream 和 code cache。该协议负责：

1. 从打包的 `@deepseek-ai/dsh-web-frontend/dist` 提供主页面和静态资源。
2. 把其它 `/api/...` 请求转发到已认证的 Host。
3. 自动为主应用 WebSocket 请求补 Host 认证 Cookie。

源码：

- `apps/desktop/src/main.ts:189-199`
- `apps/desktop/src/main.ts:797-813`
- `apps/desktop/src/web-document.ts:97-113`

```ts
protocol.handle(SCHEME, request => {
  if (url.hostname === 'app') {
    if (appStaticPath(url.pathname)) return serveWebDocument(...)
    return forwardWebRequest(request, hostUrl, hostCookie)
  }
})
```

### 1.3 前后端业务通信

Agent 业务请求不走 Electron IPC。当前有两条主要通道：

- Unary RPC：浏览器 HTTP `POST /api/<endpoint>`。
- 实时流：WebSocket `/api/remote.mux`。

源码：

- `packages/client/connection/src/client/rpc.ts:34-81`
- `packages/client/connection/src/client/socket.ts:49-65`
- `packages/api/gateway/src/stream-protocol.ts:6-7`
- `packages/api/gateway/src/stream-server.ts:54-113`

```ts
const rpcId = RpcId(randomUuid())
const response = await fetch(`${channel}/${endpoint}`.slice(1), {
  method: 'POST',
  body: JSON.stringify({ type: 'client-request', rpcId, method: endpoint, payload }),
})

const url = new URL(path.slice(1), base)
url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
return new WebSocket(url.href)
```

Electron IPC 目前用于：

- boot readiness 与 Host injections
- fatal startup reporting
- locale bootstrap
- 原生目录选择
- 文件拖拽和文件保存
- 快捷键
- 更新状态与安装确认
- 原生主题同步
- Platform 内嵌页面
- Host 停止和进程生命周期

典型 channel 定义在 `apps/desktop/src/ipc.ts:11-47`，preload 暴露在 `apps/desktop/src/preload-app.ts:89-135`。

## 2. 插件、扩展、Skill 与 MCP 侧载机制

### 2.1 持久插件与 bundle

DSH 的可扩展核心是 Cordis 插件树。持久侧载单位是 bundle，不是简单往某个 `plugins/` 目录丢文件。

Desktop profile 固定位于：

```text
$DSH_HOME/profiles/desktop/
  package.json
  cordis.patch.yml
  cordis.yml
  node_modules/
  pnpm-lock.yaml
```

源码：

- `apps/desktop/src/paths.ts:17-21`
- `packages/boot/app-boot/src/profile.ts:5-14`
- `packages/boot/app-boot/src/profile.ts:39-42`

`package.json` 中有两类 DSH 字段：

- `dependencies`：pnpm 安装的外部包。
- `dsh.profile.bundles`：有序 bundle 层列表。

每个 bundle 的 `package.json` 用 `dsh.bundle.patch` 声明一个或多个 patch 文件。

类型：`packages/util/package-manifest/src/types.ts:70-99`

```ts
export interface DshBundleManifest {
  patch: string | string[]
  platforms?: string[]
  listedByDefault?: boolean
}

export interface DshProfileManifest {
  bundles?: string[]
}

export interface DshClientManifest {
  platform: string
  inject?: string[]
  immediately?: boolean
  external?: string[]
}
```

实际 Desktop 插件安装流程：

1. 至少启动一次 Desktop，让 `$DSH_HOME/profiles/desktop` 初始化。
2. 完全退出 Desktop。
3. 使用 Desktop 自带 CLI 执行：

```powershell
dsh plugin --profile desktop add <package>
```

4. 重新启动 Desktop。

说明：`apps/desktop/README.md:136-146`

Desktop 的 Host 与插件运行在同一个 Electron Node-mode 进程中。已安装 Host 代码执行在 workspace sandbox 之外。Plugin Manager 文档明确说明安装需要 `danger-full-access` 或单次审批，见 `packages/boot/plugin-manager/README.md:12-18`。

### 2.2 外部插件 Manifest 与目录约定

一个同时提供 Host Tool 和浏览器 UI 的外部包需要：

- ESM package
- Host 入口 `main` / `exports["."]`
- 浏览器入口 `exports["./client"]`
- `dsh.bundle.patch`
- `dsh.client.platform: "web"`

示例：

```json
{
  "name": "@example/visualizer",
  "version": "1.0.0",
  "type": "module",
  "main": "lib/index.js",
  "exports": {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./package.json": "./package.json"
  },
  "dsh": {
    "manifestVersion": 1,
    "bundle": {
      "patch": "./cordis.patch.yml"
    },
    "client": {
      "platform": "web"
    }
  }
}
```

Desktop 运行的是 Web Client，因此 `dsh.client.platform` 使用 `"web"`，不是 `"desktop"`。

Host 扫描逻辑：

- `packages/client/modules/src/index.ts:891-917`

```ts
const decl = parseDshClient(packageName, pkg.dsh?.client)
if (decl === undefined || decl.platform !== 'web') return null
const clientRel = clientExportOf(packageName, pkg.exports)
```

浏览器 bundle 必须是已构建产物，当前约定为 `lib/client.js`。Host 从 `/plugins` 提供该文件，Client 通过 `window.__ModuleLoader__.load({ id, factory })` 注册。源码：

- `packages/client/modules/README.md:17-49`
- `apps/web/tests/fixtures/plugins/fixture-live-client/client.js:1-13`

### 2.3 外部插件能否注册新的后端 Tool

可以。

Host 插件入口导出 `apply`，在 `apply` 中调用：

```ts
ctx.tools.register(defineTool({
  name: 'render_visual',
  description: '...',
  parameters: { /* ... */ },
  output: { schema: { /* ... */ }, render: (...) => [...] },
  async execute(args, exec) { /* ... */ },
}))
```

注册点：

- `packages/core/tools/src/index.ts:111-153`
- `packages/core/tools/src/contracts.ts:26-103`

工具注册后，schema 自动进入 system-prompt 的 tool assembly：

```ts
ctx.systemPrompt.tools(({ scope, toolSet }) => {
  const executor = this.selectExecutor(scope)
  const description = executor.describe(this.definitions(scope, toolSet))
  return { ...description, ... }
})
```

源码：`packages/core/tools/src/index.ts:111-117`

### 2.4 外部插件能否注册前端 UI

可以，但只能通过已有 Slot 或已有 Conversation/View 注册面。

当前前端插件可直接注册：

- `tool.call.toolview`
- `conversation.chat.markdown.fence`
- `conversation.chat.node`
- `conversation.chat.turnTail`
- `conversation.chat.assistant-actions`
- Sidebar/right-panel/document preview 等其它已声明 Slots

Tool Card 示例：

```ts
ctx.slots.inject('tool.call.toolview', () =>
  ctx.slots.register({
    name: 'tool.call.toolview',
    key: 'render_visual',
  }, VisualToolCard))
```

Markdown 代码块示例：

```ts
ctx.slots.inject('conversation.chat.markdown.fence', () =>
  ctx.slots.register({
    name: 'conversation.chat.markdown.fence',
    key: 'visual',
  }, VisualFence))
```

自定义 Durable Chat Node：

```ts
ctx.uiConversation.events.register(visualDefinition)

ctx.slots.inject('conversation.chat.node', () =>
  ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'visual-artifact',
  }, VisualNode))
```

源码：

- `packages/client/ui-tool/src/client/contract/slots.ts:15-55`
- `packages/client/ui-chat/src/client/contract/slots.ts:429-506`
- `packages/client/ui-conversation/src/client/contract/conversation.ts:212-273`
- `packages/client/ui-workflow-run/src/client/index.ts:25-36`

Slot 的生命周期绑定 Cordis effect。插件卸载后，注册、样式和 DOM 副作用应随 effect 一起释放。

### 2.5 Electron preload 与自定义脚本注入

外部插件不能注册新的 Electron preload。

固定 preload 入口：

- 源码：`apps/desktop/src/preload-app.ts`
- 构建产物：`apps/desktop/lib/preload-app.cjs`
- 构建规则：`apps/desktop/tsdown.config.ts:95-108`
- BrowserWindow 使用点：`apps/desktop/src/main.ts:488-489`、`apps/desktop/src/main.ts:1322-1325`

主应用 preload 只通过 `contextBridge` 暴露受限 API：

- `dshOnboarding`
- `__DSH_DIRECTORY_PICKER__`
- `__DSH_HOST_PATHS__`
- `dshDesktopBoot`
- `dshPlatform`
- `dshDesktop`
- `__DSH_LOCALE__`

Host 插件另有 Web index 注入点：

`webserver/index-inject` 支持：

- `global`
- `script`
- `script-src`
- `script-preload`
- `style`
- `html`

类型：`packages/host/webserver/src/injections.ts:14-31`

这是可信 Host 插件代码对主页面做的 index 注入，不是外部 Client 包的 preload hook。

### 2.6 Skill 机制

Skill 是本地磁盘上的指令包，不会自行注册 Tool 或前端 UI。

目录：

| 优先级 | 来源 | 路径 |
| --- | --- | --- |
| 100 | project-dsh | `<projectRoot>/.dsh/skills` |
| 200 | project-agents | `<projectRoot>/.agents/skills` |
| 300 | custom | `Config.customSkillDirs` |
| 400 | user-dsh | `$DSH_HOME/skills` |
| 500 | user-agents | `$DSH_AGENTS_HOME/skills` |
| 600 | bundled | `Config.bundledSkillDir` |

源码：`packages/skill/skill-filesystem/src/index.ts:256-264`

格式：

```text
.dsh/skills/
  visualizer/
    SKILL.md
```

或：

```text
.dsh/skills/
  visualizer.md
```

`SKILL.md` 使用 YAML frontmatter，至少包含：

```yaml
---
name: visualizer
description: ...
whenToUse: ...
---

Instruction body...
```

Skill 可以指导模型读取规范并调用 Tool，但不能替代 Client 插件注册 UI renderer。

### 2.7 MCP 机制

MCP 是外部后端 Tool 接入方式，不是前端 UI 插件格式。

配置位置：

- Desktop profile 的 `mcp-manager` row
- 实际持久化通过 profile 的 `cordis.patch.yml`
- 运行期插件可调用 `ctx.mcpManager.register(name, entry)`

源码：

- `packages/mcp/mcp-manager/src/index.ts:195-196`
- `packages/mcp/mcp-manager/src/index.ts:288-303`
- `packages/bundle/web-app/cordis.patch.yml:153-154`

模型看到的工具名：

```text
mcp__<serverName>__<toolName>
```

MCP Tool 结果默认进入通用 Tool Card。MCP 协议本身没有“注册前端 Tool renderer”的字段；若要专属 UI，仍需额外 Client 插件按完整 MCP 工具名注册 `tool.call.toolview`。

### 2.8 进程内动态 Cordis Extension

仓库另有 `packages/extensions`：

- `cordis-host-runner`
- `cordis-client-runner`
- `ui-cordis`
- `tool-cordis`

它支持程序化定义 Host/Client 两侧代码、审批、运行和停止。但：

- 定义属于单个 Session
- 进程内有效
- 重启丢失
- 当前没有模型工具创建动态定义
- 持久侧载仍使用 Plugin Manager

源码：

- `packages/extensions/cordis-host-runner/README.md:12-31`
- `docs/subsystems/extensions.md`

## 3. Tool 调用与流式渲染管线

### 3.1 Tool 定义与注册

核心定义：

```ts
export interface ToolDefinition extends ToolSchema {
  readonly output: ToolOutputDefinition
  execute(args: unknown, exec: ToolRunContext): Promise<unknown>
  projectContent?(...): ContentBlock[] | undefined
  finalizeContent?(...): ContentBlock[] | undefined
  presentCall?(args: unknown): ToolCallView | undefined
  presentResult?(args: unknown, result: ToolResult): ToolResultView | undefined
}
```

源码：`packages/core/tools/src/contracts.ts:26-103`

注册：

```ts
ctx.tools.register(definition, { when? })
```

源码：`packages/core/tools/src/index.ts:121-153`

Tool 声明只向模型暴露：

- `name`
- `description`
- JSON Schema `parameters`

`output`、`execute`、presentation callbacks 等不会直接发给模型。

### 3.2 Tool 参数流

模型适配器发出：

```ts
export type StreamChunk =
  | { type: 'text-delta'; index: number; text: string }
  | { type: 'reasoning-delta'; index: number; text: string }
  | {
      type: 'tool-call-delta'
      index: number
      id: ToolCallId
      name?: string
      argumentsDelta: string
    }
  | ...
```

源码：`packages/llm/llm/src/types.ts:488-508`

Agent 实时帧：

```ts
export type AssistantStreamFrame =
  | { type: 'start'; attemptId; revision; turn; step }
  | { type: 'chunk'; attemptId; revision; index; time; chunk: StreamChunk }
  | { type: 'end'; attemptId; revision; index; outcome }
```

源码：`packages/core/agent/src/runtime-types.ts:154-188`

事件：

```ts
'agent/assistant-stream'(payload: { agent: Agent; frame: AssistantStreamFrame }): void
```

源码：`packages/core/agent/src/runtime-types.ts:391-400`

Session follow 将其转为：

```ts
{
  type: 'assistant-stream'
  frame: SessionAssistantStreamFrame
}
```

源码：

- `packages/api/session-controller/src/types.ts:500-570`
- `packages/api/session-controller/src/client/transport.ts:172-221`

浏览器最终生成 client-only 事件：

```ts
{
  type: 'assistant/live-chunk'
  seq: number
  time: number
  data: {
    attemptId: LlmAttemptId
    turn: number
    step: number
    chunk: StreamChunk
  }
}
```

源码：`packages/api/session-controller/src/client/contract/events.ts:6-16`

### 3.3 Tool UI 三阶段

前端 Tool renderer 收到三类数据：

```ts
export type ToolCallPhaseProps =
  | { phase: 'preparing'; block: PreparingToolCall }
  | { phase: 'start'; block: StartedToolCall }
  | { phase: 'result'; block: ToolResultNode }
```

源码：`packages/client/ui-tool/src/client/contract/slots.ts:75-82`

`preparing` 阶段使用 `PartialArguments`：

- 可以读取字符串字段是否出现
- 可以读取当前前缀
- 可以读取已完成字符数
- 可以在工具参数继续流入时原地增长

源码：

- `packages/client/ui-conversation/src/client/contract/records.ts:287-315`
- `packages/client/ui-chat/src/client/conversation-nodes/tool.ts:58-91`

`tool/call` 到达后：

- `arguments` 变为完整 JSON 字符串
- 前端阶段从 `preparing` 切换为 `start`

`tool/result` 到达后：

- 切换为 `result`
- 包含最终 `content`
- 包含 `isError`
- 包含可选 `error`
- 包含可选持久化 `meta`

类型：

- `packages/client/ui-conversation/src/client/contract/records.ts:162-185`
- `packages/core/session/src/types.ts:365-393`

### 3.4 Tool Result 是否支持流式

**未找到通用流式 Tool result。**

当前核心协议是：

```ts
'tool/call': {
  turn: number
  step: number
  callId: ToolCallId
  name: string
  arguments: string
}

'tool/result': {
  turn: number
  step: number
  message: ToolResultMessage
  error?: { name: string; code: string; reason?: string }
  meta?: JsonValue
}
```

`tool/result` 表示一个已经完成的 Tool call outcome。`tools/result` 也是 observe-only final event。

源码：

- `packages/core/tools/src/events.ts:42-49`
- `packages/core/session/src/types.ts:365-393`

现有实时输出流存在，但属于其它能力：

- Background Job output ring
- Terminal stream
- Agent assistant token stream
- 自定义 durable session events

它们不是通用 Tool result 的增量协议。

### 3.5 前端 Tool Card 注册表

当前有完整注册表：

```ts
'tool.call.toolview': {
  kind: 'keyed'
  scope: 'session'
  owner: ToolCallOwnerProps
}
```

源码：`packages/client/ui-tool/src/client/contract/slots.ts:15-27`

dispatch：

```ts
renderSlot('tool.call.toolview', owner, {
  entryKey: toolName,
  fallback: renderFallback(owner),
})
```

源码：`packages/client/ui-tool/src/client/tool/ToolCallTree.tsx:45-56`

因此外部插件可以注册与后端 Tool 同名的专属卡片。

注意：后端 `ToolDefinition.presentCall/presentResult` 的内置 Web Client 不消费。`packages/core/tools/README.md:51-53` 明确说明 Web Client 根据原始 call/result 与持久化 `meta` 选择 `tool.call.toolview` renderer。

### 3.6 现有 Artifact / Canvas / Widget / Preview

- Artifact 产品组件：未找到
- Canvas 产品组件：未找到
- Widget 注册表：未找到
- 对话内联 HTML Preview：未找到
- 对话内联 SVG Preview：未找到

已有相近能力：

1. `present` Tool
   - 只声明已有文件为交付物
   - 不读取或复制文件内容
   - 生成 Turn Tail 文件卡片
   - 点击后在右侧 Sidebar 打开文件 preview
   - 源码：`packages/deliverables/tool-present/src/index.ts:37-109`

2. 右侧 Document Preview
   - 注册面：`ctx.documentPreviews`
   - metadata 类型：`DocumentPreviewDefinition`
   - body：`sidebar.right.tab.document` keyed slot
   - 支持 HTML、Markdown、code、image、PDF、Office、Excel、text
   - 源码：`packages/client/ui-sidebar-documentpreview/src/client/document/registry.ts:8-131`

3. HTML Preview
   - 静态模式：`sandbox=""` + 严格 CSP
   - 交互模式：Blob iframe + `sandbox="allow-scripts"`
   - 不是聊天内联 Artifact

4. Mermaid
   - 仅用于文档网站
   - 依赖：`website/package.json:18`
   - 未进入 Chat/Desktop 产品 bundle

5. Chart.js / D3
   - 未找到 Desktop/Web Chat 直接依赖
   - 未找到内置 Chart.js/D3 renderer
   - D3 出现在 `pnpm-lock.yaml` 中，主要来自文档 Mermaid 生态的传递依赖

## 4. 消息渲染、主题与程序化发消息

### 4.1 Assistant 消息与 Markdown

主要组件：

- `packages/client/ui-chat/src/client/chat/AssistantMarkdown.tsx:57-158`
- `packages/client/ui-primitives/src/markdown/MarkdownText.tsx:1-218`
- `packages/client/ui-primitives/src/markdown/render.tsx:1-710`

Markdown 解析栈：

- `mdast-util-from-markdown`
- `mdast-util-gfm`
- `mdast-util-math`
- `micromark`
- `micromark-extension-gfm`
- `micromark-extension-math`

当前不使用 `react-markdown`。`render.tsx:1-16` 明确说明它用 direct mdast→React renderer 替换了 `react-markdown` / `remark-rehype`。

流式 Markdown：

- 冻结已经完成的前两个块
- 只重新解析尾部
- fenced block 接收 `streaming: true`
- 完成后切换为完整 settled parse

源码：`MarkdownText.tsx:69-155`

### 4.2 Markdown Fence Slot

声明：

```ts
'conversation.chat.markdown.fence': {
  kind: 'hoc'
  scope: 'session'
  owner: MarkdownDelegateFenceInfo
}
```

源码：`packages/client/ui-chat/src/client/contract/slots.ts:429-434`

Owner：

```ts
export interface MarkdownDelegateFenceInfo {
  readonly lang: string
  readonly code: string
  readonly streaming: boolean
  readonly meta?: string
}
```

源码：`packages/client/ui-primitives/src/markdown/MarkdownDelegate.tsx:19-32`

dispatch：

```ts
const renderCode = useCallback(fence =>
  renderSlot('conversation.chat.markdown.fence', fence, {
    entryKey: fence.lang,
    children: <FenceCodeBlock ... />,
  }), [...])
```

源码：`packages/client/ui-chat/src/client/chat/ChatView.tsx:111-119`

现有内置 layers：

- `math`
- `diff`
- `patch`

源码：`packages/client/ui-chat/src/client/fence/register.ts:12-21`

### 4.3 Tool Card 与自定义 Chat Node

Tool Card：

- `tool.call.toolview`
- 按 wire tool name keyed
- 未命中时使用 generic card

自定义 Chat Node：

- Host/Client 插件写入 durable session event
- Client 注册 `ConversationNodeDefinition`
- `buildViewNode()` 生成 keyed node
- Client 注册 `conversation.chat.node` renderer

示例：

- `packages/client/ui-workflow-run/src/client/workflow-definition.ts:153-198`
- `packages/client/ui-workflow-run/src/client/index.ts:25-36`

### 4.4 主题系统

主题不是 Tailwind `class="dark"`。

DOM 状态：

```text
html[data-ds-theme-source="light|dark|system"]
body[data-ds-dark-theme]
html { color-scheme: light|dark }
```

源码：`packages/client/ui-layout/src/client/theme-presenter.ts:16-93`

```ts
document.documentElement.style.colorScheme = scheme
document.documentElement.setAttribute(THEME_SOURCE_ATTRIBUTE, ...)
if (scheme === 'dark') body.setAttribute(DARK_ATTRIBUTE, '')
else body.removeAttribute(DARK_ATTRIBUTE)
```

主题值：

- `light`
- `dark`
- `system`

丝滑第三方主题还可注册 alias token override。

核心变量：

| 类别 | 变量 |
| --- | --- |
| 背景 | `--dsw-alias-bg-base` |
| 分层背景 | `--dsw-alias-bg-layer-1`、`--dsw-alias-bg-layer-2`、`--dsw-alias-bg-layer-3` |
| Overlay | `--dsw-alias-bg-overlay` |
| 卡片 | `--dsw-alias-card-fill`、`--dsw-alias-card-fill-hover` |
| 主文字 | `--dsw-alias-label-primary` |
| 次文字 | `--dsw-alias-label-secondary` |
| 三级文字 | `--dsw-alias-label-tertiary` |
| 边框 | `--dsw-alias-border-l1`、`--dsw-alias-border-l2`、`--dsw-alias-border-l3`、`--dsw-alias-border-l4` |
| 圆角 | `--dsw-radius-xs`、`--dsw-radius-sm`、`--dsw-radius-md`、`--dsw-radius-lg`、`--dsw-radius-xl`、`--dsw-radius-panel` |

当前取值：

```css
--dsw-radius-xs: 4px;
--dsw-radius-sm: 8px;
--dsw-radius-md: 12px;
--dsw-radius-lg: 16px;
--dsw-radius-xl: 20px;
--dsw-radius-panel: 28px;
```

源码：`packages/client/ui-theme/src/styles/base.css:18-23`

暗色 palette：`packages/client/ui-theme/src/styles/design-platform.css:328-475`

### 4.5 Desktop 原生主题同步

Desktop preload 监听：

```text
html[data-ds-theme-source]
```

并把值发送到主进程：

```ts
ipcRenderer.send(DESKTOP_IPC.nativeThemeSet, value)
```

主进程设置：

```ts
nativeTheme.themeSource = source
```

源码：

- `apps/desktop/src/preload-theme.ts:18-34`
- `apps/desktop/src/main.ts:881-887`

因此 Desktop renderer 与其中的 iframe 可通过 `prefers-color-scheme` 获得与 Desktop 当前主题一致的明暗模式。

限制：

- 没有把 DSH `--dsw-*` token 值传入 iframe。
- 没有找到聊天 iframe 的主题 `postMessage` 桥。
- iframe 无法自动继承父文档 CSS 自定义属性。
- 普通 Web Client 的固定主题没有对应的跨 frame token 同步机制。

### 4.6 程序化发送消息

已有 Client 侧 API：

```ts
ctx.conversation.send(text)
```

实现：

```ts
async send(text: string): Promise<void> {
  const session = this.scopedSession('send')
  const result = await session.prompt([{ type: 'text', text }], 'queue')
  if (!result.ok) throw new Error(...)
}
```

源码：`packages/client/ui-conversation/src/client/service.ts:35-71`、`:203-213`

只填充输入框：

```ts
const input = ctx.conversation.input.for(actx)
input.setDraft(text)
```

填充并提交：

```ts
const input = ctx.conversation.input.for(actx)
input.setDraft(text)
input.submit()
```

源码：

- `packages/client/ui-conversation/src/client/contract/input.ts:185-293`
- `packages/client/ui-conversation/src/client/input/facade.ts:138-162`

网络层：

```text
ConversationController.send()
  -> Session.prompt()
  -> remote.session.prompt()
  -> Host @Remote('prompt')
```

源码：

- `packages/api/session-controller/src/client/sessions/session.ts:270-323`
- `packages/api/session-controller/src/index.ts:467-492`

### 4.7 `window.sendPrompt()` 现状

**未找到产品实现。**

检索结果：

- 没有聊天 Sandbox iframe 的 `window.sendPrompt` 注入。
- 没有对应 `postMessage` listener。
- 仓库中的 `sendPrompt` 名称只出现在测试辅助函数中。
- 现有 `postMessage` 主要用于更新遮罩、Worker RPC、实验 WebWorker runtime、Liveshare 等其它功能。

因此当前 Sandboxed iframe 不能直接调用主应用 `ctx.conversation.send()`。

## 5. CSP 安全策略与 iframe 限制

### 5.1 主应用 CSP

主 Web `index.html`：

`apps/web/index.html`

没有：

```html
<meta http-equiv="Content-Security-Policy" ...>
```

Host 渲染 index 时，`packages/host/frontend-static/src/index.ts:93-125` 只设置：

```ts
headers = { 'content-type': HTML_MIME }
```

Desktop 的 `serveWebDocument()` 只设置：

```ts
headers: { 'content-type': MIME[extname(target)] ?? 'application/octet-stream' }
```

源码：`apps/desktop/src/web-document.ts:18-35`

仓库中未找到主应用 `session.webRequest.onHeadersReceived` CSP 注入。Desktop 的 `onBeforeSendHeaders` 只用于给 WebSocket 补认证头：

`apps/desktop/src/main.ts:846-857`

### 5.2 现有受限 CSP

Shell-owned 文档有 CSP：

- `apps/desktop/renderer/welcome.html`
- `apps/desktop/renderer/update-dialog.html`
- `apps/desktop/renderer/mandatory-update.html`

静态 HTML 文件预览也生成严格 CSP：

```text
default-src 'none';
script-src 'none';
style-src 'unsafe-inline';
img-src data:;
font-src data:;
media-src data:;
connect-src 'none';
frame-src 'none';
form-action 'none';
base-uri 'none'
```

源码：`packages/client/ui-sidebar-documentpreview/src/client/html/basic-document.ts:10-21`

文件媒体路由自带：

```text
Content-Security-Policy: sandbox; default-src 'none'
```

源码：`packages/api/session-controller/src/media-references.ts:17-24`

这不等于主应用全局 CSP。

### 5.3 现有 HTML Preview iframe

交互模式：

```tsx
<iframe
  src={frame.url}
  sandbox="allow-scripts"
  data-html-preview
/>
```

源码：`packages/client/ui-sidebar-documentpreview/src/client/html/HtmlBody.tsx:68`

静态模式：

```tsx
<iframe
  srcDoc={html}
  sandbox=""
  data-html-preview
/>
```

源码：`packages/client/ui-sidebar-documentpreview/src/client/html/HtmlBody.tsx:102`

交互模式没有 `allow-same-origin`。其 iframe 是无同源权限的 opaque origin，不能读取父应用 DOM 或父页面 JS。代码说明：

- `HtmlBody.tsx:71-89`
- `bootstrap.ts:18-22`

### 5.4 `<iframe sandbox="allow-scripts" srcdoc="...">` 与外部 CDN

当前仓库没有主应用全局 CSP，因此：

- CSP 层没有找到阻止 `srcdoc` iframe 执行脚本的规则。
- `srcdoc` 会继承父文档 CSP；父文档当前没有 CSP。
- `allow-scripts` 会允许 frame 内脚本执行。
- 缺少 `allow-same-origin` 时，frame 为 opaque origin。
- 不能访问父页面 DOM、Cookie、父应用 API 或 preload bridge。

外部 CDN 加载仍受浏览器网络规则限制：

- HTTPS CDN classic `<script src>` 可由 iframe 请求。
- ES module、`fetch()`、JSON 请求需要 CDN 提供适当 CORS。
- opaque origin 的请求通常携带 `Origin: null`，CDN 必须允许该来源。
- 若应用为 HTTPS，公共 HTTP CDN 仍会触发 mixed-content 规则。
- CDN 是否支持目标域名、重定向、MIME 和 CORS，不由仓库 CSP 决定。

仓库中未找到面向下列域名的 allowlist：

- `cdnjs.cloudflare.com`
- `esm.sh`
- `cdn.jsdelivr.net`
- `unpkg.com`

因此结论是：

```text
仓库安全策略未禁止；
网络可用性由浏览器、CORS、CDN 响应头和混合内容规则决定；
当前没有专门测试或 allowlist 证明这些 CDN 在目标环境必然可用。
```

## 6. 本地工作区图片加载能力

### 6.1 工作区根目录的三种事实

1. 不可变原始项目目录：

```ts
export interface SessionHeader {
  readonly cwd?: string
}
```

源码：`packages/core/session/src/types.ts:95-117`

2. 可变有效工作目录：

```ts
'working-directory/change': {
  cwd: string
}
```

Projection：

```ts
interface SessionProjectionMap {
  workingDirectory: string | null
}
```

源码：`packages/session/working-directory/src/index.ts:52-66`

3. Workspace registry canonical 路径：

```ts
export interface Workspace {
  readonly id: WorkspaceId
  readonly path: string
}
```

源码：`packages/workspace/workspace/src/types.ts:69-78`

### 6.2 会话根目录如何跟踪

Session Header 保存原始 `cwd`。

`workingDirectory` service：

- 用 Header 的 `cwd` 初始化 projection
- 监听 `working-directory/change`
- 更新 effective directory

源码：`packages/session/working-directory/src/index.ts:98-143`

Browser 侧：

- Session summary 带 `cwd`
- Session wire header 带 `cwd`

源码：

- `packages/api/session-controller/src/types.ts:153-167`
- `packages/api/session-controller/src/types.ts:433-445`

### 6.3 WorkspaceFiles Remote 的相对根

`workspaceFiles` 使用 live Session 或 persisted Session Header：

```ts
const header = live ?? stored?.header
return {
  sessionId,
  workspaceRoot: header.cwd ?? scope.sandboxPolicy.workspaceRoot,
}
```

源码：`packages/api/workspace-files/src/index.ts:216-233`

因此 `workspaceFiles` 的相对路径根是：

1. Session Header 的原始 `cwd`
2. 没有 Header cwd 时使用 deployment sandbox workspaceRoot

它不是当前 `workingDirectory` projection。

### 6.4 Markdown 本地图片重写

ChatView 提供 file image resolver：

```ts
const fileImages = useMemo(() => ({
  fileDrag,
  resolve: path => fileMediaUrl(
    document.baseURI,
    resolveWorkspacePath(cwd, path),
  ),
  resourceAddress: path => sessionFileAddress(
    sessionId,
    resolveWorkspacePath(cwd, path),
  ),
}), [cwd, ...])
```

源码：`packages/client/ui-chat/src/client/chat/ChatView.tsx:100-110`

路径处理：

```ts
resolveWorkspacePath(cwd, 'images/a.png')
// -> <session cwd>/images/a.png

fileMediaUrl('dsh-app://app/', absolutePath)
// -> dsh-app://app/api/file?path=<encoded absolute path>
```

源码：

- `packages/util/workspace-path/src/index.ts:17-33`
- `packages/util/workspace-path/src/index.ts:112-124`

### 6.5 本地图片是否支持流式消息

只对 settled Markdown 生效。

原因：

1. `MarkdownText` 在 `streaming` 时不启用 local path 词汇表。
2. `MarkdownImage` 在 streaming 时跳过 `fileImages.resolve()`。
3. settled 后才进入 file path resolver。

源码：

- `packages/client/ui-primitives/src/markdown/MarkdownText.tsx:164-179`
- `packages/client/ui-primitives/src/markdown/render.tsx:684-702`

因此当前流式消息中的工作区相对图片不会立即重写为 `/api/file`。

### 6.6 `/api/file` 安全机制

源码：`packages/api/session-controller/src/media-references.ts:1-82`

约束：

- 只接受 GET/HEAD
- 路径必须为绝对路径
- 拒绝目录
- 要求 Host 连接已认证
- 默认受 `imageLimits.maxImageBytes` 限制
- 返回 `X-Content-Type-Options: nosniff`
- 返回 `Content-Security-Policy: sandbox; default-src 'none'`
- 使用文件版本生成可缓存 URL

重要事实：

- `/api/file` **不限制路径必须位于 workspace 内**。
- 普通文件读取可访问 Session filesystem 能访问的任意绝对路径。
- 安全边界是 Gateway 认证和 filesystem access policy，而不是 workspace path allowlist。

### 6.7 Desktop 本地文件 URL

`fileMediaUrl()` 支持：

- 普通 HTTP(S) application base
- `dsh-app://app/`

Desktop 收到请求后由自定义 protocol handler 转发到 Host，并附加 Host Cookie。

源码：

- `packages/util/workspace-path/src/index.ts:112-124`
- `apps/desktop/src/main.ts:797-813`
- `apps/desktop/src/web-document.ts:97-113`

没有发现 Tauri `convertFileSrc`。

### 6.8 Durable Attachment 图片

Durable image attachment 不走 `/api/file` 的路径重写。

流程：

```text
ImageAttachmentRef
  -> session.readAttachment()
  -> remote.session.attachment()
  -> Host attachment store
  -> browser bytes
  -> Blob URL
```

源码：

- `packages/api/session-controller/src/client/sessions/session.ts:347-363`
- `packages/client/ui-conversation/src/client/conversation/historical-images.ts:34-154`

## 附：Desktop 与 Plugin/Extension 相关目录树

```text
apps/
  desktop/
    src/
      main.ts
      preload-app.ts
      preload-theme.ts
      web-document.ts
      paths.ts
      ipc.ts
    renderer/
    electron-builder.config.mjs
    tsdown.config.ts
    package.json
  desktop-host/
    src/
      index.ts
      platform-session.ts
      operation-diagnostics.ts
  web/
    src/
      main.ts
      preview.ts
    index.html
    vite.config.ts
    package.json

packages/
  boot/
    app-boot/
      src/
        profile.ts
        profile-context.ts
        index.ts
    plugin-manager/
      src/
        index.ts
        operations.ts
        tools.ts
    hmr/
      src/

  client/
    web/
      src/
    modules/
      src/
        index.ts
        client/
    ui-renderer/
      src/
    ui-conversation/
      src/
        client/
    ui-chat/
      src/
        client/
    ui-tool/
      src/
        client/
    ui-primitives/
      src/
        markdown/
    ui-theme/
      src/
        client/
        styles/
    ui-sidebar-documentpreview/
      src/
        client/
          html/
          document/

  extensions/
    cordis-host-runner/
      src/
    cordis-client-runner/
      src/
    ui-cordis/
      src/
    tool-cordis/
      src/

  host/
    webserver/
      src/
    frontend-static/
      src/

  mcp/
    mcp-client/
      src/
    mcp-manager/
      src/

  skill/
    skill-filesystem/
      src/
```

## 最终事实汇总

- Desktop 是 Electron + React，运行完整 Web Client。
- 业务数据走 HTTP RPC 和 WebSocket，不走 Electron IPC。
- 外部 bundle 同时支持 Host Tool 和 Client UI。
- 外部 Client UI 可以注册自定义 Tool Card、Markdown fence 和 durable Chat node。
- 没有现成的内联 Artifact/Canvas/Widget 产品组件。
- Tool 参数可以流式进入 UI；通用 Tool result 只能最终提交一次。
- Markdown fenced block 可接收流式代码。
- Desktop 会把主题源同步到 `nativeTheme`，从而影响 `prefers-color-scheme`。
- 没有跨 iframe 的 DSH CSS token 桥。
- 没有产品级 `window.sendPrompt()` 或聊天 iframe message bridge。
- 主应用没有全局 CSP。
- Sandboxed iframe 的外部 CDN 不被仓库 CSP 禁止，但受 CORS/HTTPS/CDN 响应头约束。
- Markdown 本地图片在 settled 后可通过认证的 `/api/file` 加载。
- `/api/file` 允许 workspace 之外的绝对路径，认证与 filesystem policy 才是访问边界。
- 本次调研只读完成，DSH 仓库工作树保持干净。
