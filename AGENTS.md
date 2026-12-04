# AGENTS.md

Guidelines for coding agents working in this repository (`dsh-plugin-visualizer`).

## Project Overview

This repository is a standalone **DeepSeek Harness (DSH) Cordis Bundle plugin** providing inline HTML/SVG/Chart.js/D3 visualization widgets for DSH Desktop and Web:

- **Package identity**: `dsh-plugin-visualizer` ([package.json](package.json), [cordis.patch.yml](cordis.patch.yml))
- **Host entrypoint (`.`)**: [src/index.ts](src/index.ts) → built to `lib/index.js` (ESM, Node 22)
  - Registers `visualizer_read_me` and `render_widget` via `ctx.tools.register(defineTool(...))`, and registers the bundled `visualizer` skill through `ctx.skills.registerProvider(...)`.
  - When `exec.agent?.session` is present, `render_widget` first requires a successful `visualizer_read_me` call in the current tools instance (cached by session) or in Native/PTC session history; otherwise it throws `ToolArgsError` without writing a widget record.
  - After that check, `render_widget` writes a durable `plugin:visualizer/widget` session record (`{ id, turn?, callId?, title, widget_code, cwd? }`) via `appendPluginRecord` (falling back to `session.append` for mocks) while returning only `{ ok: true, title }`. Calls without a session retain this return behavior without a persistence or guide-read check.
- **Client entrypoint (`./client`)**: [src/client/index.ts](src/client/index.ts) → built to `lib/client.js` (CJS inside `window.__ModuleLoader__.load`, browser)
  - Registers `visualizerDefinition` with `ctx.uiConversation.events.register(...)` to project each `plugin:visualizer/widget` event (or legacy `render_widget` tool lifecycle) into an individual `ChatConversationViewNode`.
  - Mounts `VisualizerChatNode` into the keyed `conversation.chat.node` slot under `visualizer-widget`; `buildViewNode` uses `target: 'chat'`, `groupTree: 'turn'`, and `anchorSeq` to render each widget full-width and full-height at its exact message-flow position outside collapsible process groups.
  - Registers `GuideToolView` (`visualizer_read_me`) and compact single-line `WidgetToolView` (`render_widget`) into the `tool.call.toolview` slot.
- **Metadata & assets**: [locale/en.json](locale/en.json), [locale/zh.json](locale/zh.json), [icon.svg](icon.svg), [assets/](assets)

## Commands

Run all commands from the repository root:

- `npm run typecheck` — run `tsc --noEmit` across Host and Client TypeScript sources.
- `npm run build` — bundle `lib/index.js`, `lib/client.js`, sourcemaps, inlined CSS sheets, and inlined `morphdom` via [scripts/build.mjs](scripts/build.mjs).
- `npm test` — run automated unit/integration tests in [tests/visualizer.test.mjs](tests/visualizer.test.mjs) via `node --test`.

**Important**: `lib/` is tracked in git so local `dsh plugin --profile desktop add` works directly from checkout without requiring a separate build step. Always re-run `npm run typecheck && npm run build && npm test` after editing `src/`, `assets/*.css`, `package.json`, or `scripts/build.mjs`.

## Repository Map

- [assets/visualizer-guidelines.md](assets/visualizer-guidelines.md) — runtime guidelines read by Host [src/guide.ts](src/guide.ts) via `<!-- source: SectionName -->` markers. Trailing `---` divider and appendix sections are stripped automatically on parse.
- [assets/01-root-vars.css](assets/01-root-vars.css), [assets/02-widget-base.css](assets/02-widget-base.css), [assets/03-root-typography.css](assets/03-root-typography.css), [assets/05-theme-static-root.css](assets/05-theme-static-root.css) — canonical widget stylesheet layers inlined at build time by [src/client/widget-html.ts](src/client/widget-html.ts). Do not invent a duplicate color palette in JS/TS.
- [assets/visualizer.skill.md](assets/visualizer.skill.md) — single source of truth for the routing skill, automatically registered by the Host at runtime through `ctx.skills.registerProvider(...)` as a bundled skill and cleaned up on unload; users no longer copy it manually to `$DSH_HOME/skills/visualizer.md`.
- [src/guide.ts](src/guide.ts) — parses `<!-- source: ... -->` sections, validates expected keys, maps modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), and deduplicates sections.
- [src/skill.ts](src/skill.ts) — parses the skill frontmatter/body, exposes the assets directory as its resource base, and registers the bundled provider at rank 600 without importing `@deepseek-ai/dsh-skill` at runtime.
- [src/widget-record.ts](src/widget-record.ts) — shared Node/browser-safe constants (`PLUGIN_WIDGET_EVENT_TYPE = 'plugin:visualizer/widget'`), `VisualizerWidgetRecord` type, and `isVisualizerWidgetRecord` runtime guard.
- [src/index.ts](src/index.ts) — defines and registers `visualizer_read_me` and `render_widget`. Resolves the open turn (via optional `agents.turnBoundaryOf` or event-log scan) and cwd, appends `plugin:visualizer/widget`, and keeps tool output minimal (`{ ok: true, title }`).
- [src/client/index.ts](src/client/index.ts) — client Cordis plugin (`inject = ['slots', 'sessions', 'uiConversation']`); mounts CSS/locales, registers `visualizerDefinition`, and wires `conversation.chat.node` and `tool.call.toolview`.
- [src/client/turn-widgets.ts](src/client/turn-widgets.ts) — per-widget `uiConversation` chat projection (`visualizerDefinition`, `kind: 'visualizer-widget'`, `target: 'chat'`) correlating plugin events and `render_widget` calls by `callId`, promoting legacy pending calls on successful `tool/result`, and exposing `anchorSeq` through `buildViewNode`.
- [src/client/VisualizerChatNode.tsx](src/client/VisualizerChatNode.tsx) — keyed `conversation.chat.node` renderer validating one `VisualizerWidgetRecord` and rendering it full-width with unconstrained height via `WidgetSandbox` (`cwd` priority: record → node props → session store).
- [src/client/WidgetSandbox.tsx](src/client/WidgetSandbox.tsx) — reusable sandboxed `<iframe>` host managing `srcDoc`, theme sync, image asset proxying, height resizing (`ResizeObserver`), `window.sendPrompt`, `widget:revoke-assets` cleanup, an idempotent `widget:ready` guard (`readyRef`), and `widget:ping` sends after listener registration and on `<iframe onLoad>` to prevent handshake races.
- [src/client/WidgetToolView.tsx](src/client/WidgetToolView.tsx) & [src/client/GuideToolView.tsx](src/client/GuideToolView.tsx) — compact `DisclosureRow` process-row views for `tool.call.toolview` (`WidgetToolView` shows status + widget title only, never an inline `<iframe>`, expanding only on error/interruption).
- [src/client/locales.ts](src/client/locales.ts) & [src/client/styles.ts](src/client/styles.ts) — runtime bilingual (`en`/`zh`) copy resolver (integrating optional `ctx.get('locale')` with standalone fallback; `useVisualizerTranslator` memoizes `localeService.bind(ns)` by `localeService` and includes `revision` in `useCallback` deps so callbacks refresh on language changes) and injected host stylesheet rules.
- [src/client/widget-stream.ts](src/client/widget-stream.ts) — `sanitizeStreamingMarkup` and `parseSettledWidget` (ordered external CDN script descriptors + inline scripts, preserving non-JS data `<script>` blocks).
- [src/client/widget-theme.ts](src/client/widget-theme.ts) — observes `body[data-ds-dark-theme]` and maps `--dsw-alias-*` tokens to `--color-background-*`, `--color-text-*`, and `--color-border-*`.
- [src/client/widget-images.ts](src/client/widget-images.ts) — scans local `<img src>` / `<image href|xlink:href>` references, rejects paths containing `\0`, resolves against `cwd` / `home`, and fetches blobs via parent `/api/file?path=...` while enforcing `ALLOWED_IMAGE_MIME_TYPES` (9-type image MIME allowlist, pre-filtering non-image `Content-Type` headers with no `application/octet-stream` fallback).
- [src/client/widget-html.ts](src/client/widget-html.ts) — generates iframe `srcdoc` with CSP, ordered CSS layers (`05` → `03` → `01` → `02` + minimal host styles), `<div id="root"></div>`, bundled `morphdom`, `applyWidgetTheme`, overridden `window.matchMedia`, debounced `ResizeObserver` (`[20, 2400]`), `window.sendPrompt`, `Blob` URL loading/revocation (`onload`/`onerror`) for inline `<script type="module">` blocks so script chains never hang, `widget:ready` responses to trusted `widget:ping` messages, and image Blob URL lifecycle management.
- [src/types/ambient.d.ts](src/types/ambient.d.ts) & [src/types/client.ts](src/types/client.ts) — ambient declarations (`*.css`, `virtual:morphdom`, `@deepseek-ai/dsh-client-ui-primitives`) and Client slot/session/`uiConversation` contracts, including `ConversationNodeContext`, `buildViewNode`, keyed-slot injection, and `ChatNodeViewProps`.

## Architecture & DSH Constraints

1. **Client External Baseline (`PLATFORM_MODULES`) & Boot Order (`dsh.client.inject`)**
   - [scripts/build.mjs](scripts/build.mjs) rejects any Client external import outside DSH's `PLATFORM_MODULES` list (`react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@deepseek-ai/cordis`, `zod`, `@tanstack/react-virtual`, `@deepseek-ai/dsh-client-store`, `@deepseek-ai/dsh-client-ui-slots`, `@deepseek-ai/dsh-client-ui-primitives`, `@deepseek-ai/dsh-client-ui-dockkit`).
   - Bundle any browser helper libraries (like `morphdom`) directly into `lib/client.js` and keep them in `devDependencies`, not runtime `dependencies`.
   - Use `import * as React from 'react'` or named imports in `src/client/` (never bare `import React from 'react'`, since Vite module-namespace objects in DSH's module table do not guarantee `__esModule`).
   - Keep `dsh.client.inject` in [package.json](package.json) aligned with core UI dependencies (`@deepseek-ai/dsh-client-ui-conversation`, `@deepseek-ai/dsh-client-ui-chat`, `@deepseek-ai/dsh-client-ui-renderer`, `@deepseek-ai/dsh-client-ui-tool`, `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-api-remotes`) so their bundles arrive before this plugin materializes. Keep optional services (`locale`, `remote`) accessed via `ctx.get(...)` rather than hard Cordis `inject` so lightweight test harnesses still run cleanly.

2. **Host `peerDependencies`, Durable Plugin Events & Tool Schema Subset**
   - `@deepseek-ai/cordis`, `@deepseek-ai/dsh-session`, and `@deepseek-ai/dsh-tools` must remain in `peerDependencies` (and in Host `external` inside [scripts/build.mjs](scripts/build.mjs)) so DSH routes linked plugin imports (`routeLinked`) to the host runtime installation.
   - In DSH `0.2.2+`, session persistence validation rejects non-core event types on reload unless `event.ignorable === true`. Use the `plugin:` prefix (`plugin:visualizer/widget`) and call `@deepseek-ai/dsh-session`'s `appendPluginRecord` via namespace import (`import * as dshSession`) when available on a real `Session` instance (falling back to `session.append` for mocks/older local dev deps), attaching numeric `turn` when an active turn is open and `callId` when available for per-widget correlation; `visualizerDefinition` uses the event `seq` as the chat node's `anchorSeq`.
   - Real DSH `tool/result` events place the call ID in `data.message.source.callId` (and matching `data.message.toolCallId`) rather than `data.message.callId`; `hasSuccessfulGuideRead` in [src/index.ts](src/index.ts) checks `source.callId` → `toolCallId` → `callId`.
   - `defineTool` schemas only support DSH's restricted JSON Schema subset (`type`, `oneOf`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `const`, plus annotation fields). Object schemas must declare `additionalProperties` explicitly. Keywords like `minItems` throw `JsonSchemaError`; validate non-empty arrays or custom constraints inside `execute` using `ToolArgsError`.

3. **Sandbox & Security Rules**
   - `<iframe sandbox="allow-scripts">` in [src/client/WidgetSandbox.tsx](src/client/WidgetSandbox.tsx) must **never** add `allow-same-origin`.
   - Because an opaque sandbox origin cannot load parent-created `blob:` URLs, parent fetches `/api/file?path=...`, transfers `ArrayBuffer` + `mimeType` over `postMessage`, and the iframe creates/revokes its own `URL.createObjectURL(...)`. Because DSH Host's `/api/file` performs no MIME-category filtering, [src/client/widget-images.ts](src/client/widget-images.ts) must preserve `\0` path rejection and `ALLOWED_IMAGE_MIME_TYPES` allowlist validation (never falling back to `application/octet-stream`).
   - Dynamically inserted `src`-less `<script type="module">` elements do not fire a `load` event per the HTML spec; [src/client/widget-html.ts](src/client/widget-html.ts) must materialize them via `Blob` URLs (allowed by `WIDGET_CSP`'s `script-src ... blob:`) and call `URL.revokeObjectURL` in `onload`/`onerror`.
   - Every `postMessage` handler (both parent and iframe), including the `widget:ping` / `widget:ready` re-handshake, must verify `event.source` and `frameId`, and parent `widget:ready` handling must remain idempotent (`readyRef` guard).

4. **Theme, Streaming, and Hook Discipline**
   - Preserve the inverse border strength mapping in [src/client/widget-theme.ts](src/client/widget-theme.ts): `--dsw-alias-border-l4` (strongest) → `--color-border-primary`, `--dsw-alias-border-l3` → `--color-border-secondary`, `--dsw-alias-border-l2` → `--color-border-tertiary` (which feeds `--border`).
   - Always read `block.args.text(...)` / `block.args.value(...)` during React render in [src/client/WidgetToolView.tsx](src/client/WidgetToolView.tsx) and [src/client/GuideToolView.tsx](src/client/GuideToolView.tsx) so DSH `PartialArguments` keeps live-streaming subscriptions active. In [src/client/WidgetSandbox.tsx](src/client/WidgetSandbox.tsx), keep `srcDoc` stable across `preparing` → `start` → `result` transitions and guard `mode: 'final'` script execution (`settledCodeSentRef`) so scripts execute once; in [src/client/VisualizerChatNode.tsx](src/client/VisualizerChatNode.tsx), invoke all React hooks unconditionally before validating the widget record or returning `null`.
   - CSS injected inside [src/client/WidgetSandbox.tsx](src/client/WidgetSandbox.tsx) depends strictly on `<div id="root"></div>` and layer order `05` → `03` → `01` → `02`.

5. **CLI Installation (Local Desktop Testing)**
   - Ensure DeepSeek Harness Desktop is completely closed before modifying the `desktop` profile:
     - Install: `dsh plugin --profile desktop add <repo-path>`
     - Remove: `dsh plugin --profile desktop remove dsh-plugin-visualizer`
   - When linked via `link:<repo-path>` in the `desktop` profile, rebuilding `lib/` and restarting DSH Desktop picks up `package.json`, `lib/index.js`, and `lib/client.js` directly.
