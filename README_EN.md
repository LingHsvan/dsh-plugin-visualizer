# dsh-plugin-visualizer

[中文](./README.md) | English

An inline visualization Cordis Bundle plugin for **DeepSeek Harness (DSH)** Desktop and Web (current version `0.1.3`). It renders interactive HTML widgets, SVG diagrams, UI mockups, Chart.js charts, and D3 visualizations directly in the conversation flow inside an isolated sandbox.

## Key Features

* **Inline Chat Flow Rendering**: Mounts each widget directly into the message stream via `conversation.chat.node` (`groupTree: 'turn'` and `anchorSeq`) at full width with auto-sizing height (`20px`–`2400px`), avoiding collapsible tool-view height limits.

* **Automatic Bundled Skill Registration**: Registers the bundled `visualizer` skill on startup via `ctx.skills.registerProvider` (and cleans it up on unload), eliminating manual file copying into user skill directories.

* **Modular Design Guidelines**: Exposes `visualizer_read_me` and `render_widget` tools supporting five on-demand modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), enforcing a successful guide read per session before rendering.

* **Isolated Sandbox & Verified Messaging**: Runs inside `<iframe sandbox="allow-scripts">` (without `allow-same-origin`) with a strict CDN CSP allowlist; all parent–iframe `postMessage` handlers verify both `event.source` and `frameId`.

* **Live Theme Synchronization**: Observes host `body[data-ds-dark-theme]` and `--dsw-alias-*` CSS tokens, maps them to widget theme variables, and overrides `window.matchMedia('(prefers-color-scheme: ...)')` for seamless light/dark switching.

* **Secure Local Image Proxying**: Scans `<img src>` and SVG `<image href / xlink:href>` local paths, fetches them on the host via `/api/file?path=...`, transfers `ArrayBuffer` payloads to the sandbox as Blob URLs, and revokes them on unmount.

* **Two-Way Interaction & Bilingual UI**: Exposes `window.sendPrompt(prompt)` inside the sandbox to send follow-up prompts back to the conversation, with built-in English and Chinese UI copy.

## Requirements

| Requirement | Version |
| ----- | ----- |
| DeepSeek Harness (`dsh`) | `>=0.2.0-0 <0.3.0` |
| Node.js (local development / build) | Node 22+ (Host bundle targets `node22`) |

## Installation & Removal

Pre-built `lib/` artifacts are tracked in Git, so you can install directly from a local clone without running a build step first.

> Close DeepSeek Harness Desktop completely before modifying the `desktop` profile.

```bash
# 1. Clone the repository
git clone https://github.com/LingHsvan/dsh-plugin-visualizer.git

# 2. Install into the desktop profile
dsh plugin --profile desktop add <local-repo-path>
```

To remove the plugin:

```bash
dsh plugin --profile desktop remove dsh-plugin-visualizer
```

## How It Works & Tools

Once installed and enabled, the Host automatically registers the `visualizer` skill along with two tools:

| Tool Name | Required Parameters | Description |
| ----- | ----- | ----- |
| `visualizer_read_me` | `modules: string[]` | Loads visual design rules, color palettes, SVG setup, and layout guidelines for the requested modules. |
| `render_widget` | `title: string`, `widget_code: string` | Renders a raw HTML/SVG fragment (without Markdown code fences or `<!DOCTYPE>` wrappers) inline in the conversation UI. |

### Supported Guideline Modules (`modules`)

| Module | Use Cases | Additional Guideline Sections Loaded |
| ----- | ----- | ----- |
| `diagram` | Flowcharts, architecture diagrams, structural and illustrative diagrams | `getDiagramTypes` |
| `mockup` | UI mockups, metric cards, and comparison layouts | `getUIComponents`, `getInteractiveGuidance` |
| `interactive` | Interactive explainers and simulators with controls and state changes | `getUIComponents`, `getInteractiveGuidance` |
| `chart` | Chart.js charts and D3 data / choropleth visualizations | `getUIComponents`, `getChartJsRules`, `getD3ChoroplethRules` |
| `art` | SVG illustrations and decorative visuals | `getArtGuidance` |

> Every module request automatically includes the base sections: `getCoreDesignSystem`, `getColorPalette`, and `getSvgSetup`.

### Persistence & Rendering Pipeline

1. **Pre-Render Validation**: When an active session is present, `render_widget` verifies that `visualizer_read_me` has succeeded in the current session (in-memory cache or session history); otherwise it throws `ToolArgsError`.

2. **Durable Event Storage**: After validation, the Host appends a `plugin:visualizer/widget` record via `appendPluginRecord` (containing `id`, `turn`, `callId`, `title`, `widget_code`, and `cwd`), while returning only `{ ok: true, title }` to keep tool output compact in context.

3. **Client Projection & Rendering**: The Client registers `visualizerDefinition` with `uiConversation.events.register(...)` to project `plugin:visualizer/widget` events (and legacy `render_widget` tool calls) into `visualizer-widget` chat nodes rendered by `VisualizerChatNode` and `WidgetSandbox`. Meanwhile, `GuideToolView` and `WidgetToolView` stay compact as single-line rows in `tool.call.toolview` (expanding only on error or interruption).

## Sandbox Capabilities & Constraints

* **CSP Allowed CDNs**: External scripts, images, fonts, and network requests are restricted to:

  * `https://cdnjs.cloudflare.com`

  * `https://esm.sh`

  * `https://cdn.jsdelivr.net`

  * `https://unpkg.com`

* **Auto-Resizing Height**: Uses a `ResizeObserver` on `#root` with debounced sync to the outer `<iframe>` (clamped between `20px` and `2400px`).

* **Streaming & Settled Execution**: Uses bundled `morphdom` for incremental DOM patching during streaming, then loads external CDN scripts in order and executes inline scripts once settled (while preserving non-JS data `<script>` blocks).

* **Local Image Resolution**: Supports workspace-relative paths (resolved against session `cwd`), `~/` paths (resolved against host `home`), absolute paths, and `file://` URLs.

* **Interactive Prompt Bridge**: Call `window.sendPrompt("Your follow-up prompt")` inside widget scripts to send a new message to the active conversation.

## Local Development & Build

```bash
# Install dev dependencies
npm install

# Run TypeScript typecheck
npm run typecheck

# Bundle Host (lib/index.js) and Client (lib/client.js)
npm run build

# Run unit and integration tests
npm test
```

> **Note**: Because `lib/` is tracked in Git for direct local installation, always re-run `npm run typecheck && npm run build && npm test` after modifying `src/`, `assets/*.css`, `package.json`, or `scripts/build.mjs`. When linked via `link:<repo-path>` in the `desktop` profile, rebuilding `lib/` and restarting DeepSeek Harness Desktop picks up changes directly.

## Repository Structure

| Path | Description |
| ----- | ----- |
| `src/index.ts` | Host entrypoint registering `visualizer_read_me`, `render_widget`, and the bundled skill provider |
| `src/guide.ts` | Parses `<!-- source: ... -->` sections and module mappings from `assets/visualizer-guidelines.md` |
| `src/skill.ts` | Parses `assets/visualizer.skill.md` and registers the bundled SkillProvider (`rank: 600`) |
| `src/widget-record.ts` | Shared `plugin:visualizer/widget` event constant and `VisualizerWidgetRecord` validator |
| `src/client/index.ts` | Client entrypoint mounting styles, bilingual locales, event projection, and slot components |
| `src/client/turn-widgets.ts` | `visualizerDefinition` chat node projection (`callId` correlation and `anchorSeq` positioning) |
| `src/client/VisualizerChatNode.tsx` | Inline chat node renderer for `conversation.chat.node` |
| `src/client/WidgetSandbox.tsx` | Sandboxed `<iframe>` host managing theme sync, resizing, image proxying, and `sendPrompt` |
| `src/client/widget-html.ts` | Generates `srcdoc` HTML with CSP, ordered CSS layers, and inlined `morphdom` |
| `src/client/widget-theme.ts` | Host theme token mapper (`--dsw-alias-*` → `--color-*`) and live observer |
| `src/client/widget-images.ts` | Local image reference scanner, path resolver, and `/api/file` proxy fetcher |
| `src/client/widget-stream.ts` | Streaming HTML sanitizer and settled script extractor |
| `src/client/GuideToolView.tsx` / `WidgetToolView.tsx` | Compact single-line status rows for `tool.call.toolview` |
| `assets/` | Visual design guidelines, inlined CSS layers (`01`–`05`), and `visualizer.skill.md` |
| `locale/` | Bilingual UI strings (`en.json`, `zh.json`) |
| `scripts/build.mjs` | esbuild bundler enforcing `PLATFORM_MODULES` externals and inlining `morphdom` |
| `tests/visualizer.test.mjs` | Host and Client automated test suite |
| `cordis.patch.yml` | DSH Cordis Bundle plugin mount configuration |
