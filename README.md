# dsh-plugin-visualizer

中文 | [English](./README_EN.md)

适用于 **DeepSeek Harness (DSH)** Desktop 与 Web 的内联可视化 Cordis Bundle 插件（当前版本 `0.1.3`）。支持在对话正文中以隔离沙箱直接渲染 HTML 交互组件、SVG 示意图、UI 原型、Chart.js 图表与 D3 可视化视图。

## 核心特性

* **对话正文内联渲染**：通过 `conversation.chat.node`（`groupTree: 'turn'` 与 `anchorSeq`）将每个可视化组件直接嵌入到消息流中的对应位置，全宽展示且高度在 `20px`–`2400px` 间自适应，不再受折叠工具栏高度限制。

* **内置 Skill 自动注册**：插件 Host 启动时通过 `ctx.skills.registerProvider` 自动注册内置的 `visualizer` Skill（卸载时自动清理），无需手动复制文件到用户目录。

* **按需加载视觉设计指南**：提供 `visualizer_read_me` 与 `render_widget` 两个工具，支持按 `diagram`、`mockup`、`interactive`、`chart`、`art` 五个模块按需加载视觉规范，并在同一会话内强制校验先读指南再渲染。

* **隔离沙箱与安全通信**：使用 `<iframe sandbox="allow-scripts">`（不含 `allow-same-origin`）与严格 CSP 白名单隔离执行环境；父子窗口所有 `postMessage` 通信均校验 `event.source` 与 `frameId`。

* **实时主题同步**：监听宿主 `body[data-ds-dark-theme]` 与 `--dsw-alias-*` CSS 变量变化并自动映射到组件样式变量，同时覆盖沙箱内 `window.matchMedia('(prefers-color-scheme: ...)')`，支持浅色/深色模式无缝切换。

* **本地图片安全代理**：自动扫描组件中的 `<img src>` 与 SVG `<image href / xlink:href>` 本地路径，由宿主通过 `/api/file?path=...` 拉取并以 `ArrayBuffer` 传入沙箱转为 Blob URL，卸载时自动回收。

* **双向交互与双语界面**：沙箱内暴露 `window.sendPrompt(prompt)` 用于向当前会话发送追问；客户端内置中文与英文界面文案。

## 环境要求

| 依赖项 | 版本要求 |
| ----- | ----- |
| DeepSeek Harness (`dsh`) | `>=0.2.0-0 <0.3.0` |
| Node.js（本地开发 / 构建） | Node 22+（Host 构建目标为 `node22`） |

## 安装与卸载

仓库已追踪预构建的 `lib/` 产物，克隆后可直接通过 DSH CLI 安装，无需额外执行构建。

> 修改 `desktop` profile 前，请先完全关闭 DeepSeek Harness Desktop。

```bash
# 1. 克隆仓库
git clone https://github.com/LingHsvan/dsh-plugin-visualizer.git

# 2. 安装到 Desktop profile
dsh plugin --profile desktop add <仓库本地路径>
```

如需卸载插件：

```bash
dsh plugin --profile desktop remove dsh-plugin-visualizer
```

## 工作原理与工具说明

安装并启用插件后，Host 会自动注册 `visualizer` Skill 以及以下两个工具：

| 工具名称 | 必填参数 | 说明 |
| ----- | ----- | ----- |
| `visualizer_read_me` | `modules: string[]` | 按模块加载可视化设计规范、色板、SVG 与布局规则。 |
| `render_widget` | `title: string`, `widget_code: string` | 传入纯 HTML/SVG 片段（无需 Markdown 代码块或 `<!DOCTYPE>` 包装），在对话正文中渲染可视化组件。 |

### 支持的指南模块（`modules`）

| 模块值 | 适用场景 | 加载的附加规范章节 |
| ----- | ----- | ----- |
| `diagram` | 流程图、架构图、结构示意与说明图 | `getDiagramTypes` |
| `mockup` | 界面原型、信息卡片与对比视图 | `getUIComponents`, `getInteractiveGuidance` |
| `interactive` | 带控件、状态切换的交互式解释器与模拟器 | `getUIComponents`, `getInteractiveGuidance` |
| `chart` | Chart.js 数据图表与 D3 地图/数据可视化 | `getUIComponents`, `getChartJsRules`, `getD3ChoroplethRules` |
| `art` | SVG 插画与装饰性图形 | `getArtGuidance` |

> 所有模块均会自动附带基础规范章节：`getCoreDesignSystem`、`getColorPalette`、`getSvgSetup`。

### 会话持久化与渲染链路

1. **前置校验**：当存在活跃会话时，`render_widget` 会检查当前会话（内存缓存或历史事件）中是否已成功调用过 `visualizer_read_me`，未调用则抛出 `ToolArgsError`。

2. **事件落盘**：校验通过后，Host 通过 `appendPluginRecord` 写入 `plugin:visualizer/widget` 事件（包含 `id`、`turn`、`callId`、`title`、`widget_code`、`cwd`），而工具本身仅返回精简结果 `{ ok: true, title }`，避免完整代码占用上下文。

3. **前端投影与渲染**：Client 端通过 `uiConversation.events.register(visualizerDefinition)` 将 `plugin:visualizer/widget` 事件（及兼容的旧版 `render_widget` 工具调用）投影为 `visualizer-widget` 节点，由 `VisualizerChatNode` 与 `WidgetSandbox` 在正文流中渲染；同时在 `tool.call.toolview` 中以紧凑单行状态栏展示 `GuideToolView` 与 `WidgetToolView`（仅在出错或中断时展开详情）。

## 沙箱能力与约束

* **CSP 允许的外部 CDN**：仅允许从以下源加载外部脚本、图片、字体或请求资源：

  * `https://cdnjs.cloudflare.com`

  * `https://esm.sh`

  * `https://cdn.jsdelivr.net`

  * `https://unpkg.com`

* **高度自适应**：沙箱内通过 `ResizeObserver` 监听 `#root` 容器高度变化，并防抖同步至外层 `<iframe>`（范围 `20px`–`2400px`）。

* **流式与定稿渲染**：流式阶段内置 `morphdom` 增量更新 DOM；定稿后按顺序加载外部 CDN 脚本并执行内联脚本（同时保留非 JS 数据 `<script>` 块）。

* **本地图片路径**：支持工作区相对路径（基于会话 `cwd`）、`~/` 路径（基于宿主 `home`）、绝对路径及 `file://` URL。

* **沙箱交互 API**：在组件脚本中调用 `window.sendPrompt("你的提示词")` 可直接向当前对话发送新消息。

## 本地开发与构建

```bash
# 安装开发依赖
npm install

# TypeScript 类型检查
npm run typecheck

# 构建 Host (lib/index.js) 与 Client (lib/client.js)
npm run build

# 运行单元测试与集成测试
npm test
```

> **提示**：由于 `lib/` 目录受 Git 追踪以支持本地直接安装，修改 `src/`、`assets/*.css`、`package.json` 或 `scripts/build.mjs` 后，请务必重新执行 `npm run typecheck && npm run build && npm test`。若通过 `link:<repo-path>` 链接到 `desktop` profile，重新构建并重启 DeepSeek Harness Desktop 即可生效。

## 目录结构

| 路径 | 说明 |
| ----- | ----- |
| `src/index.ts` | Host 入口：注册 `visualizer_read_me`、`render_widget` 与内置 Skill Provider |
| `src/guide.ts` | 解析 `assets/visualizer-guidelines.md` 中的 `<!-- source: ... -->` 章节与模块映射 |
| `src/skill.ts` | 解析 `assets/visualizer.skill.md` 并注册内置 Skill Provider（`rank: 600`） |
| `src/widget-record.ts` | 共享事件类型 `plugin:visualizer/widget` 与 `VisualizerWidgetRecord` 校验 |
| `src/client/index.ts` | Client 入口：挂载样式、双语词典、事件投影与插槽组件 |
| `src/client/turn-widgets.ts` | `visualizerDefinition` 对话节点投影逻辑（按 `callId` 关联与 `anchorSeq` 定位） |
| `src/client/VisualizerChatNode.tsx` | 正文内联可视化节点渲染器 |
| `src/client/WidgetSandbox.tsx` | 沙箱 `<iframe>` 宿主：管理主题同步、高度调整、本地图片代理与 `sendPrompt` 桥接 |
| `src/client/widget-html.ts` | 生成含 CSP、内联样式层与 `morphdom` 的 `srcdoc` 文档 |
| `src/client/widget-theme.ts` | 宿主主题变量映射（`--dsw-alias-*` → `--color-*`）与变化监听 |
| `src/client/widget-images.ts` | 本地图片引用扫描、路径解析与 `/api/file` 代理拉取 |
| `src/client/widget-stream.ts` | 流式 HTML 清洗与定稿脚本提取 |
| `src/client/GuideToolView.tsx` / `WidgetToolView.tsx` | `tool.call.toolview` 紧凑单行状态视图 |
| `assets/` | 视觉指南文档、内联 CSS 样式层（`01`–`05`）与 `visualizer.skill.md` |
| `locale/` | 中英文界面文案（`zh.json`、`en.json`） |
| `scripts/build.mjs` | esbuild 构建脚本（校验 `PLATFORM_MODULES` 外部依赖白名单并内联 `morphdom`） |
| `tests/visualizer.test.mjs` | Host 与 Client 端自动化测试套件 |
| `cordis.patch.yml` | DSH Cordis Bundle 插件挂载配置 |
