# AGENTS.md

Guidelines for coding agents working in this repository (`dsh-plugin-visualizer`).

## Project Overview

This repository is a standalone **DeepSeek Harness (DSH) Cordis Bundle plugin** providing inline HTML/SVG/Chart.js/D3 visualization widgets for DSH Desktop and Web:

- **Package identity**: `dsh-plugin-visualizer` ([package.json](package.json), [cordis.patch.yml](cordis.patch.yml))
- **Host entrypoint (`.`)**: [src/index.ts](src/index.ts) → built to `lib/index.js` (ESM, Node 22)
  - Registers `visualizer_read_me` and `render_widget` via `ctx.tools.register(defineTool(...))`.
- **Client entrypoint (`./client`)**: [src/client/index.ts](src/client/index.ts) → built to `lib/client.js` (CJS inside `window.__ModuleLoader__.load`, browser)
  - Registers `GuideToolView` (`visualizer_read_me`) and `WidgetToolView` (`render_widget`) into the `tool.call.toolview` slot.
- **Metadata & assets**: [locale/en.json](locale/en.json), [locale/zh.json](locale/zh.json), [icon.svg](icon.svg), [assets/](assets)

## Commands

Run all commands from the repository root:

- `npm run typecheck` — run `tsc --noEmit` across Host and Client TypeScript sources.
- `npm run build` — bundle `lib/index.js`, `lib/client.js`, sourcemaps, inlined CSS sheets, and inlined `morphdom` via [scripts/build.mjs](scripts/build.mjs).
- `npm test` — run automated unit/integration tests in [tests/visualizer.test.mjs](tests/visualizer.test.mjs) via `node --test`.

**Important**: `lib/` is tracked in git so local `dsh plugin --profile desktop add` works directly from checkout without requiring a separate build step. Always re-run `npm run typecheck && npm run build && npm test` after editing `src/`, `assets/*.css`, or `scripts/build.mjs`.

## Repository Map

- [assets/visualizer-guidelines.md](assets/visualizer-guidelines.md) — runtime guidelines read by Host [src/guide.ts](src/guide.ts) via `<!-- source: SectionName -->` markers. Trailing `---` divider and appendix sections are stripped automatically on parse.
- [assets/01-root-vars.css](assets/01-root-vars.css), [assets/02-widget-base.css](assets/02-widget-base.css), [assets/03-root-typography.css](assets/03-root-typography.css), [assets/05-theme-static-root.css](assets/05-theme-static-root.css) — canonical widget stylesheet layers inlined at build time by [src/client/widget-html.ts](src/client/widget-html.ts). Do not invent a duplicate color palette in JS/TS.
- [assets/visualizer.skill.md](assets/visualizer.skill.md) — standalone routing skill template to copy manually to `$DSH_HOME/skills/visualizer.md`.
- [src/guide.ts](src/guide.ts) — parses `<!-- source: ... -->` sections, validates expected keys, maps modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), and deduplicates sections.
- [src/index.ts](src/index.ts) — defines and registers `visualizer_read_me` and `render_widget`. `render_widget` returns only `{ ok: true, title }` so large HTML payloads are not echoed back into model context.
- [src/client/widget-stream.ts](src/client/widget-stream.ts) — `sanitizeStreamingMarkup` (for `preparing` streaming chunks) and `parseSettledWidget` (ordered external CDN script descriptors + inline scripts, preserving non-JS data `<script>` blocks).
- [src/client/widget-theme.ts](src/client/widget-theme.ts) — observes `body[data-ds-dark-theme]` and maps `--dsw-alias-*` tokens to `--color-background-*`, `--color-text-*`, and `--color-border-*`.
- [src/client/widget-images.ts](src/client/widget-images.ts) — scans local `<img src>` / `<image href|xlink:href>` references, resolves against `cwd` / `home`, and fetches authenticated blobs via parent `/api/file?path=...`.
- [src/client/widget-html.ts](src/client/widget-html.ts) — generates iframe `srcdoc` with CSP, ordered CSS layers (`05` → `03` → `01` → `02` + minimal host styles), `<div id="root"></div>`, bundled `morphdom`, `applyWidgetTheme`, overridden `window.matchMedia`, debounced `ResizeObserver` (`[20, 2400]`), `window.sendPrompt`, and Blob URL lifecycle management.
- [src/client/WidgetToolView.tsx](src/client/WidgetToolView.tsx) & [src/client/GuideToolView.tsx](src/client/GuideToolView.tsx) — React views for `tool.call.toolview`.
- [src/types/ambient.d.ts](src/types/ambient.d.ts) & [src/types/client.ts](src/types/client.ts) — ambient declarations (`*.css`, `virtual:morphdom`, `@deepseek-ai/dsh-client-ui-primitives`) and Client slot/session contracts.

## Architecture & DSH Constraints

1. **Client External Baseline (`PLATFORM_MODULES`)**
   - [scripts/build.mjs](scripts/build.mjs) rejects any Client external import outside DSH's `PLATFORM_MODULES` list (`react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `@deepseek-ai/cordis`, `zod`, `@tanstack/react-virtual`, `@deepseek-ai/dsh-client-store`, `@deepseek-ai/dsh-client-ui-slots`, `@deepseek-ai/dsh-client-ui-primitives`, `@deepseek-ai/dsh-client-ui-dockkit`).
   - Bundle any browser helper libraries (like `morphdom`) directly into `lib/client.js` and keep them in `devDependencies`, not runtime `dependencies`.
   - Use `import * as React from 'react'` or named imports in `src/client/` (never bare `import React from 'react'`, since Vite module-namespace objects in DSH's module table do not guarantee `__esModule`).

2. **Host `peerDependencies` & Tool Schema Subset**
   - `@deepseek-ai/cordis` and `@deepseek-ai/dsh-tools` must remain in `peerDependencies` so DSH routes linked plugin imports to the host runtime installation.
   - `defineTool` schemas only support DSH's restricted JSON Schema subset (`type`, `oneOf`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `const`, plus annotation fields). Object schemas must declare `additionalProperties` explicitly. Keywords like `minItems` throw `JsonSchemaError`; validate non-empty arrays or custom constraints inside `execute` using `ToolArgsError`.

3. **Sandbox & Security Rules**
   - `<iframe sandbox="allow-scripts">` in `WidgetToolView` must **never** add `allow-same-origin`.
   - Because an opaque sandbox origin cannot load parent-created `blob:` URLs, parent fetches `/api/file?path=...`, transfers `ArrayBuffer` + `mimeType` over `postMessage`, and the iframe creates/revokes its own `URL.createObjectURL(...)`.
   - Every `postMessage` handler (both parent and iframe) must verify `event.source` and `frameId`.

4. **Theme, Streaming, and Hook Discipline**
   - Preserve the inverse border strength mapping in [src/client/widget-theme.ts](src/client/widget-theme.ts): `--dsw-alias-border-l4` (strongest) → `--color-border-primary`, `--dsw-alias-border-l3` → `--color-border-secondary`, `--dsw-alias-border-l2` → `--color-border-tertiary` (which feeds `--border`).
   - Always read `block.args.text(...)` / `block.args.value(...)` during React render so DSH `PartialArguments` keeps live-streaming subscriptions active. Keep `srcDoc` stable across `preparing` → `start` → `result` transitions and guard `mode: 'final'` script execution (`settledCodeSentRef`) so scripts execute once.
   - CSS injected inside `WidgetToolView` depends strictly on `<div id="root"></div>` and layer order `05` → `03` → `01` → `02`.

5. **CLI Installation (Local Desktop Testing)**
   - Ensure DeepSeek Harness Desktop is completely closed before modifying the `desktop` profile:
     - Install: `dsh plugin --profile desktop add <repo-path>`
     - Remove: `dsh plugin --profile desktop remove dsh-plugin-visualizer`
