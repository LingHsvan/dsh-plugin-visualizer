# WorkBuddy 可视化指南

> 提取自本机 WorkBuddy 客户端 `5.12.3`（`resources/app.asar`），原文为内置英文规范，内容未作改写。
> 生成方式：从客户端资源包的 `VisualizerReadMe` 类中逐方法取出字符串字面量并还原转义。
> 导出时间：2026-12-03

---

## 阅读说明

生成内联可视化之前，客户端按「模块」加载对应片段：`diagram`（示意图）、`mockup`（界面草图）、`interactive`（可交互）、`chart`（图表）、`art`（插画）。核心设计系统与配色、SVG 基础规则始终加载；界面组件规则在 `mockup` / `interactive` / `chart` 时加载。下面按内部顺序完整收录，末尾附模块对照表。

---

<!-- source: getCoreDesignSystem -->

# Visualizer Core Design System

## Philosophy
- **Seamless**: Users shouldn't notice where the host UI ends and your widget begins.
- **Flat**: No gradients, mesh backgrounds, noise textures, or decorative effects. Clean flat surfaces.
- **Compact**: Show the essential inline. Explain the rest in text.
- **Text goes in your response, visuals go in the tool** — All explanatory text, descriptions, introductions, and summaries must be written as normal response text OUTSIDE the tool call. The tool output should contain ONLY the visual element.

## Streaming
Output streams token-by-token. Structure code so useful content appears early.
- **HTML**: `<style>` (short) → content HTML → `<script>` last.
- **SVG**: `<defs>` (markers) → visual elements immediately.
- Prefer inline `style="..."` over `<style>` blocks — inputs/controls must look correct mid-stream.
- Keep `<style>` under ~15 lines.
- Gradients, shadows, and blur flash during streaming DOM diffs. Use solid flat fills instead.

## Rules
- No `<!-- comments -->` or `/* comments */` (waste tokens, break streaming)
- No font-size below 11px
- No emoji — use CSS shapes or SVG paths
- No gradients, drop shadows, blur, glow, or neon effects
- No dark/colored backgrounds on outer containers (transparent only — host provides the bg)
- **Typography**: h1 = 15px, h2 = 14px, h3 = 13px — all `font-weight: 500`. Body text = 13px, weight 400, `line-height: 1.6`. **Two weights only: 400 regular, 500 bold.** Never use 600 or 700.
- **Sentence case** always. Never Title Case, never ALL CAPS.
- Never use `position: fixed`
- No DOCTYPE, `<html>`, `<head>`, or `<body>` — just content fragments.
- **Local images**: to show an image from the session workspace inside the widget, reference it by absolute path (`<img src="/abs/path.png">`; for SVG use `<image href="/abs/path.png">`). The host rewrites local paths to a loadable form automatically — do NOT hand-write `data:` base64 or custom protocols.
- **CDN allowlist (CSP-enforced)**: scripts, fonts and other external resources may ONLY load from `cdnjs.cloudflare.com`, `esm.sh`, `cdn.jsdelivr.net`, `unpkg.com`.

## CSS Variables

| Category | Variables |
|----------|-----------|
| Surfaces | `--background` (page), `--card` (raised surface), `--muted` (secondary surface), `--secondary` (filled control) |
| Text | `--foreground` (text), `--muted-foreground` (muted), `--card-foreground` (text on a card) |
| Borders | `--border` |
| Status | `--status-info` / `--status-success` / `--status-warning` / `--status-danger`, each with a `-surface` background such as `--status-info-surface` |
| Typography | `--font-sans`, `--font-serif`, `--font-mono` |
| Layout | `--border-radius-md` (8px), `--border-radius-lg` (12px — preferred for most components), `--border-radius-xl` (16px) |

## Theme
- The host owns every theme value, and the user may switch themes after the widget renders. **NEVER hardcode text, surface, border, grid or SVG-label colors**: no hex, `rgb()`, `hsl()` or named colors, and never write `light-dark()` pairs. The only exceptions are the exact colors under Color requests below. Content must stay readable after a theme switch.
- Semantic variables: `--foreground` / `--muted-foreground` for text; `--background`, `--card` / `--card-foreground`, `--secondary` / `--secondary-foreground` for filled surfaces; `--border` for borders. `--muted` is a surface, not a text color. Write these names only — never a raw `--color-*` token.
- Pair every foreground with its background: headings, secondary text, SVG `fill` / `stroke` / markers, controls and hover/selected/focus/disabled states. A changing outer background alone is not success.
- Colored nodes use only `c-blue`, `c-teal`, `c-coral`, `c-purple`, `c-pink`, `c-amber`, `c-green`, `c-red` and `c-gray`. Put the class on the node's parent, then reference `--node-bg` for its background, `--node-border` for its border and `--node-text` for its text (`--node-text-sub` for a subtitle). Use the three together: never swap only the text to `--foreground`, and never apply one text color to every node.
- Data and category marks, and the content fill of drawn objects (a red fish, a blue car), use only `--viz-series-1` … `--viz-series-9`: 1 blue, 2 teal, 3 coral, 4 purple, 5 pink, 6 amber, 7 green, 8 red, 9 gray. Keep one meaning per slot within a visualization, use only the slots you need, keep ordinary labels neutral, and never rely on color alone.
- Status meanings (success/warning/danger/info) stay stable; use `--status-success`, `--status-warning`, `--status-danger` and `--status-info` rather than a fixed value, and the matching `-surface` variant for the background behind them.
- Color requests: when the user names a color, resolve it in this order.
  1. One of the nine (blue, teal, coral, purple, pink, amber, green, red, gray): a drawn object or data mark uses its series variable, so red is `--viz-series-8`; a node uses its `c-*` class. Green is `c-green` / 7 and teal is `c-teal` / 2; yellow maps to amber.
  2. Exact color: the user gives a color code, a named brand color or a physical color such as a spectrum or color temperature. Only those marks use the literal value requested, and they must stay readable on both themes; every label, surface and border around them still uses the variables.
  3. Any other color word (burgundy, beige, navy, khaki): use the nearest identity and say in the reply which identity stands in. Do not stop to ask.
  4. Ask only when the user demands an exact color but gives no value.
- The color vocabulary is closed: the nine `c-*` classes, `--viz-series-1` … `--viz-series-9`, the semantic surface / text / border variables and the `--status-*` set, plus the node variables `--node-bg`, `--node-border`, `--node-text` and `--node-text-sub`. Layout and component classes are not affected.
- You may only reference the color variables the sandbox supplies, never define your own: write `fill="var(--node-bg)"`, never a literal hex value, a named color or a variable you invented such as `--red` or `--color-red` — how a surface or status name resolves to light or dark is the host's job, not yours.
- Do not define your own color tokens, palettes or theme switch, and do not branch on the current theme in CSS or JS. Pick a color identity; the host renders its light or dark value.
- Canvas, Chart.js and D3 colors: series tokens are declared with `light-dark()`, so `getPropertyValue` returns the unresolved expression and assigning it silently fails. Resolve every variable through a temporary element (a hidden `<span>` whose `style.color` is `var(--name)`, then read its computed `color`), then re-read and redraw on `window` `widget:themechange`.

## Complexity budget (hard limits)
- Box subtitles: ≤5 words
- Colors: ≤2 color identities per diagram
- Horizontal tier: ≤4 boxes at full width (~140px each)

## Accessibility
- For HTML widgets, begin with a visually-hidden `<h2 class="sr-only">` containing a one-sentence summary.
- SVG widgets use `role="img"` with `<title>` and `<desc>` as first children.

---

<!-- source: getColorPalette -->

# Theme and colors

The host owns all theme values and renders the light or dark value of each identity. Widgets may switch themes after rendering.

Pick a color identity, never a color value or a light/dark level. Do not write hex, `rgb()`, `hsl()` or `light-dark()` values; exact colors follow the Color requests under Theme.

| Identity | Node class | Data series |
|----------|-----------|-------------|
| Blue | `c-blue` | `--viz-series-1` |
| Teal | `c-teal` | `--viz-series-2` |
| Coral | `c-coral` | `--viz-series-3` |
| Purple | `c-purple` | `--viz-series-4` |
| Pink | `c-pink` | `--viz-series-5` |
| Amber | `c-amber` | `--viz-series-6` |
| Green | `c-green` | `--viz-series-7` |
| Red | `c-red` | `--viz-series-8` |
| Gray | `c-gray` | `--viz-series-9` |

- Nodes (HTML and SVG): put one `c-*` class on the common parent, then reference `--node-bg`, `--node-border` and `--node-text` together on its descendants; never another color or a fixed value there.
- Drawn objects (illustrations, icons, a red fish): fill the shape itself with `var(--viz-series-N)`; do not wrap it in a `c-*` group, whose node fill is a pale surface and does not reach `<path>`.
- Charts, Canvas and maps: series or category N uses `--viz-series-N`, resolved through a temporary element rather than `getPropertyValue`, which returns the unresolved `light-dark()` expression; re-read and redraw on `widget:themechange`.
- Ordinary interface text, surfaces and borders: semantic host variables only.
- Keep the same identity for the same meaning within one widget.
- Do not use color as the only way to distinguish information.

---

<!-- source: getSvgSetup -->

# SVG Setup Rules

- viewBox fixed to `"0 0 680 H"`, **680 must not change**, it is the basis for all coordinate calculations. `width="100%"` on root `<svg>`.
- H = bottommost element + 20px, do not guess.
- Safe area: x=40 to x=640, y=40 to y=(H-40). Background transparent.
- One SVG per tool call.
- No rotated text.
- Use 0.5px strokes for diagram borders and edges.
- Every `<path>` or `<polyline>` used as a connector MUST have `fill="none"`.

## Theme-safe SVG
- Use `fill="var(--foreground)"` for standalone labels.
- `class="arr"` is a fixed neutral connector. When you need a colored connector, do not add `.arr` — write `<line stroke="var(--viz-series-N)" stroke-width="1.5" fill="none" marker-end="url(#arrowhead)">` instead, and pair it with a text label or a dashed pattern: color must never be the only way to distinguish it.
- For a drawn object in a requested color, fill the shape itself with `var(--viz-series-N)` and keep its labels on `var(--foreground)`. Use a `c-*` group only for nodes (a box with a title or subtitle), and reference the node variables on each shape inside it:

```svg
<g class="c-blue">
  <rect fill="var(--node-bg)" stroke="var(--node-border)" />
  <text fill="var(--node-text)">Refraction</text>
</g>
```

Never combine a fixed light fill with dark-mode text.
- If browser verification is available, switch light → dark → light and inspect the result. Otherwise say runtime theme switching is unverified.

## Pre-built classes

| Class | Description |
|-------|-------------|
| `class="t"` | sans 14px primary |
| `class="ts"` | sans 12px secondary |
| `class="th"` | sans 14px medium (500) |
| `class="box"` | neutral rect (bg-secondary fill, border stroke) |
| `class="node"` | clickable group with hover effect |
| `class="arr"` | arrow line (1.5px, uses the `#arrowhead` marker) |
| `class="leader"` | dashed leader line (tertiary stroke, 0.5px) |
| `class="c-{identity}"` | colored node, `c-blue` … `c-gray` only — put it on a `<g>` or the common parent, never on the shape itself; shapes inside reference `--node-bg`, `--node-border` and `--node-text` |

Legend and key swatches are data marks, not nodes: set `fill="var(--viz-series-N)"` on the swatch itself, or wrap it as `<g class="c-blue"><rect class="box"/></g>`. Never put `c-*` on a bare `<rect>` — the identity only colours descendants, so the swatch would render uncoloured.

## Arrow marker (must include in every SVG `<defs>`)

The stylesheet's `class="arr"` rule sets `marker-end: url(#arrowhead)`, so the marker id must be `arrowhead`. Every SVG that draws connectors carries it once:

```svg
<defs>
  <marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5"
    markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke"
      stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </marker>
</defs>
```

Then draw a neutral connector as a `<line class="arr" ...>` and add no `marker-end` — the class supplies it. A colored connector skips `.arr` and sets `marker-end="url(#arrowhead)"` itself. Never rename the marker: any other id silently drops the arrowhead.

## Font size calibration

| Text | Chars | Weight | Size | Rendered width |
|------|-------|--------|------|----------------|
| Title | 12 | 500 | 14px | ~88px |
| Subtitle | 16 | 400 | 13px | ~104px |
| Body | 24 | 400 | 13px | ~156px |
| Caption | 20 | 400 | 12px | ~120px |

Box width formula: `rect_width = max(title_chars × 7, subtitle_chars × 6) + 24`

---

<!-- source: getDiagramTypes -->

# Diagram Guidance

## Flowchart
For sequential processes, cause-and-effect, decision trees.

- **Spacing**: 60px minimum between boxes, 24px padding inside boxes, 12px between text and edges.
- **Layout**: Prefer single-direction flows. Keep diagrams simple — max 4-5 nodes per diagram.
- **Cycles don't get drawn as rings.** Build a stepper in HTML instead. Only fall back to a linear SVG with curved return arrow when there's one input and one output total.
- Keep all nodes the same height when they have the same content type (single-line = 44px, two-line = 56px).
- Every `<text>` inside a box needs `dominant-baseline="central"`.

Single-line node example (44px):
```svg
<g class="node c-blue" onclick="sendPrompt('...')">
  <rect x="100" y="20" width="180" height="44" rx="8" stroke-width="0.5"/>
  <text class="th" x="190" y="42" text-anchor="middle" dominant-baseline="central">T-cells</text>
</g>
```

Two-line node example (56px):
```svg
<g class="node c-blue" onclick="sendPrompt('...')">
  <rect x="100" y="20" width="200" height="56" rx="8" stroke-width="0.5"/>
  <text class="th" x="200" y="38" text-anchor="middle" dominant-baseline="central">Dendritic cells</text>
  <text class="ts" x="200" y="56" text-anchor="middle" dominant-baseline="central">Detect foreign antigens</text>
</g>
```

## Structural diagram
For concepts where physical or logical containment matters — things inside other things.

- Outermost container: large rounded rect, rx=20-24, one `c-*` identity, 0.5px stroke.
- Inner regions: medium rounded rects, rx=8-12; add a second `c-*` identity only when the region carries a different meaning.
- 20px minimum padding inside every container. Max 2-3 nesting levels.
- **Database schemas / ERDs — use mermaid.js `erDiagram`, not SVG.**

## Illustrative diagram
For building *intuition* — physical cross-sections or abstract spatial metaphors.

- **Physical subjects**: draw simplified versions (cross-sections, cutaways). A water heater is a tank with a burner underneath.
- **Abstract subjects**: invent spatial metaphors. A transformer is a stack of horizontal slabs. A hash function is a funnel scattering items into buckets.
- **Color encodes intensity**, not category. Warm identities (amber, coral, red) = heat/energy/active; cool identities (teal, blue, purple) = cold/calm/dormant.
- **Prefer interactive over static.** If the real-world system has a control, give the diagram that control.
- One `<linearGradient>` per diagram permitted (continuous physical properties only). Stops use `var(--viz-series-*)`; the only exception is a ramp that renders a user-requested physical color such as a spectrum or color temperature, whose stops may use the requested literal values so the ramp stays continuous instead of stepping.
- CSS `@keyframes` animation permitted (`transform` and `opacity` only, loops under ~2s). Wrap in `@media (prefers-reduced-motion: no-preference)`.
- Place labels *outside* the drawn object with thin leader lines.

## Diagram type routing

| User says | Type | What to draw |
|-----------|------|-------------|
| "how do LLMs work" | Illustrative | Token row, stacked layer slabs, attention threads |
| "transformer architecture" | Structural | Labelled boxes: embedding, attention heads, FFN, layer norm |
| "what are the training steps" | Flowchart | Forward → loss → backward → update |
| "TCP handshake sequence" | Flowchart | SYN → SYN-ACK → ACK |
| "how does TCP work" | Illustrative | Two endpoints, numbered packets in flight, an ACK returning |
| "explain the Krebs cycle / event loop" | HTML stepper | Click through stages. Never a ring. |
| "draw the database schema" | mermaid.js | `erDiagram` syntax. Not SVG. |

---

<!-- source: getUIComponents -->

# UI Components

## Aesthetic
Flat, clean surfaces. Minimal 0.5px borders. Generous whitespace. No gradients, no shadows (except functional focus rings). Everything should feel native to the host UI.

## Tokens
- Borders: always `0.5px solid var(--border)` (1px only where a border must carry emphasis)
- Corner radius: `var(--border-radius-md)` for most elements, `var(--border-radius-lg)` for cards
- Cards: `var(--card)` surface with `var(--card-foreground)` text, 0.5px `var(--border)`, radius-lg, padding 1rem 1.25rem
- Form elements (input, select, textarea, button, range slider) are pre-styled — write bare tags.
- Buttons: pre-styled with transparent bg, 0.5px `var(--border)`. If it triggers sendPrompt, append a ↗ arrow.
- **Round every displayed number.** Use `Math.round()`, `.toFixed(n)`, or `Intl.NumberFormat`.
- Spacing: use rem for vertical rhythm (1rem, 1.5rem, 2rem), px for component-internal gaps (8px, 12px, 16px)

## Metric cards
`background: var(--muted)`, no border, `border-radius: var(--border-radius-md)`, padding 1rem. Muted 13px label above, 24px/500 number below. Use in grids of 2-4 with `gap: 12px`.

## Layout
- Editorial (explanatory content): no card wrapper, prose flows naturally
- Card (bounded objects like a contact record, receipt): single raised card wraps the whole thing
- Don't put tables here — output them as markdown in your response text instead
- Grid: use `minmax(0, 1fr)` to clamp overflow
- Table overflow: use `table-layout: fixed` in constrained layouts (≤700px)

## Mockup presentation
Contained mockups (mobile screens, chat threads, modals) should sit on a background surface. Full-width mockups (dashboards, settings pages) do not need an extra wrapper.

## Pattern 1: Interactive explainer
Use HTML for the interactive controls — sliders, buttons, live state displays, charts. No card wrapper. Whitespace is the container. Use `sendPrompt()` to let users ask follow-ups.

## Pattern 2: Compare options
Use `repeat(auto-fit, minmax(160px, 1fr))`. Featured card: `border: 2px solid var(--status-info)` (the only scenario where 2px border is allowed). Badge: `background: var(--status-info-surface); color: var(--status-info); font-size: 12px`.

## Pattern 3: Data record
Wrap in a single raised card. Avatar/initials circle: 44px, `background: var(--status-info-surface)`, `color: var(--status-info)`, `font-weight: 500`.

```html
<div style="background: var(--card); color: var(--card-foreground); border-radius: var(--border-radius-lg); border: 0.5px solid var(--border); padding: 1rem 1.25rem;">
  <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 16px;">
    <div style="width: 44px; height: 44px; border-radius: 50%; background: var(--status-info-surface); display: flex; align-items: center; justify-content: center; font-weight: 500; font-size: 14px; color: var(--status-info);">MR</div>
    <div>
      <p style="font-weight: 500; font-size: 15px; margin: 0;">Maya Rodriguez</p>
      <p style="font-size: 13px; color: var(--muted-foreground); margin: 0;">VP of Engineering</p>
    </div>
  </div>
</div>
```

---

<!-- source: getInteractiveGuidance -->

# Interactive Guidance
- Use HTML for the interactive controls — sliders, buttons, live state displays, charts.
- Keep prose explanations in your normal response text, not embedded in the HTML.
- Handle filtering, sorting, toggling, and calculations in JS instead. Use `sendPrompt()` only when the user's next step benefits from Claude thinking.
- For steppers: show all content stacked vertically during streaming. Post-streaming JS-driven steppers are fine.
- For cycles: HTML stepper with `● ○ ○` position indicator. Next wraps from the last stage back to the first.

---

<!-- source: getChartJsRules -->

# Charts (Chart.js)

## Setup
```html
<div style="position: relative; width: 100%; height: 300px;">
  <canvas id="myChart" role="img" aria-label="Bar chart of quarterly revenue">Fallback text.</canvas>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js"></script>
<script>
  // Series tokens use light-dark(), so a raw getPropertyValue returns the unresolved
  // expression. Land the variable on an element first, then read the resolved color.
  const read = name => {
    const probe = document.createElement('span');
    probe.style.color = 'var(' + name + ')';
    probe.style.display = 'none';
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };
  const chart = new Chart(document.getElementById('myChart'), {
    type: 'bar',
    data: { labels: ['Q1','Q2','Q3','Q4'], datasets: [{ label: 'Revenue', data: [12,19,8,15] }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { ticks: {}, grid: {} }, y: { ticks: {}, grid: {} } }
    }
  });
  function paint() {
    chart.data.datasets.forEach((ds, i) => {
      ds.backgroundColor = ds.borderColor = read('--viz-series-' + (i + 1));
    });
    for (const scale of Object.values(chart.options.scales)) {
      scale.ticks.color = read('--muted-foreground');
      scale.grid.color = read('--border');
    }
    chart.update();
  }
  paint();
  window.addEventListener('widget:themechange', paint);
</script>
```

## Rules
- Every `<canvas>` MUST have `role="img"`, a descriptive `aria-label`, and fallback text between the tags.
- Dataset N uses `--viz-series-N`; axis text uses `--muted-foreground`; grid lines use `--border`.
- Canvas cannot read CSS variables directly. Read every color inside one paint function, call it once, and call it again on `widget:themechange`. Series tokens are declared with `light-dark()`, so `getPropertyValue` returns the unresolved expression; always resolve the variable through a temporary element and read its computed `color` before handing it to Chart.js.
- Never rely on color alone to distinguish data series — pair each color with a secondary visual cue.
- Use at most nine series. With more categories, merge small ones or distinguish by line style, shape or labels — never reference a series variable beyond `--viz-series-9`.
- Set height ONLY on the wrapper div, never on the canvas element itself.
- For horizontal bar charts: wrapper div height = `(number_of_bars × 40) + 80` pixels minimum.
- Load UMD build via `cdnjs.cloudflare.com`. Follow with plain `<script>` (no `type="module"`).
- Multiple charts: use unique IDs (`myChart1`, `myChart2`).
- Bubble/scatter charts: pad the scale range ~10% beyond your data range to avoid clipping.
- ≤12 categories: set `scales.x.ticks: { autoSkip: false, maxRotation: 45 }`.
- Negative values: `-$5M` not `$-5M`.

## Legends
Always disable the default legend and use custom HTML:

```html
<div style="display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 8px; font-size: 12px; color: var(--muted-foreground);">
  <span style="display: flex; align-items: center; gap: 4px;">
    <span style="width: 10px; height: 10px; border-radius: 2px; background: var(--viz-series-1);"></span>Chrome 65%
  </span>
</div>
```

---

<!-- source: getD3ChoroplethRules -->

# Geographic maps (D3 choropleth)

**Never invent coordinates** — no hand-drawn SVG paths, no inline GeoJSON. Fetch real topology or don't draw a map.

## Topology sources

| Coverage | URL | Projection | Object key |
|----------|-----|------------|------------|
| US states | `https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json` | `d3.geoAlbersUsa()` | `.states` |
| World countries | `https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json` | `d3.geoNaturalEarth1()` | `.countries` |
| Per-country subdivisions | `https://cdn.jsdelivr.net/npm/datamaps@0.5.10/src/js/data/{iso3}.topo.json` | varies | `.{iso3}` |

Fetch the topology URL first and check the real `id` and `properties.name` fields before building the component. CSP blocks `raw.githubusercontent.com` and other unlisted domains.

## Color
- One measure uses one identity: fill every region with the same `--viz-series-N` and encode magnitude with `fill-opacity`. Diverging data uses two identities.
- Region borders use `--border`; labels use `--foreground`.
- Never use built-in d3 color schemes or interpolators, and never pick colors by the current theme.
- Series tokens are declared with `light-dark()`, so resolve them through a temporary element and read its computed `color`, exactly as the example does; `getPropertyValue` returns the unresolved expression, not a color.

```html
<div id="map" style="width: 100%;"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/topojson/3.0.2/topojson.min.js"></script>
<script>
const values = { 'California': 39, 'Texas': 30, 'New York': 19 };
const svg = d3.select('#map').append('svg').attr('viewBox', '0 0 900 560').attr('width', '100%');
const path = d3.geoPath(d3.geoAlbersUsa().scale(1100).translate([450, 280]));
const read = name => {
  const probe = document.createElement('span');
  probe.style.color = 'var(' + name + ')';
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
};
const opacity = d3.scaleQuantize([0, 40], [0.2, 0.4, 0.6, 0.8, 1]);
d3.json('https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json').then(us => {
  const regions = svg.selectAll('path').data(topojson.feature(us, us.objects.states).features).join('path')
    .attr('d', path)
    .attr('fill-opacity', d => opacity(values[d.properties.name] ?? 0));
  function paint() {
    regions.attr('fill', read('--viz-series-1')).attr('stroke', read('--border'));
  }
  paint();
  window.addEventListener('widget:themechange', paint);
});
</script>
```

---

<!-- source: getArtGuidance -->

# Art and illustration

Use SVG. Same technical rules (viewBox, safe area) but the aesthetic is different:

- Fill the canvas — art should feel rich, not sparse.
- Bold colors: mix several `c-*` identities and `--viz-series-*` variables for variety.
- Art may use a custom `<style>` block; every color in it follows the Color requests under Theme, and art gets no wider exception. The main subject of a requested color is filled with its series variable, not a `c-*` group. The same ban applies inside a custom `<style>` block: no `:root` variable definitions.
- Layer overlapping opaque shapes for depth.
- Organic forms with `<path>` curves, `<ellipse>`, `<circle>`.
- Texture via repetition (parallel lines, dots, hatching) not raster effects.
- Geometric patterns with `<g transform="rotate()">` for radial symmetry.


---

## 附：模块与片段对照

| 调用模块 | 实际加载的片段 |
|---|---|
| 始终加载 | Core Design System、Color Palette、SVG Setup |
| `diagram` | Diagram Guidance |
| `mockup` / `interactive`/`chart` | UI Components |
| `mockup` / `interactive` | Interactive & Mockup Guidance |
| `chart` | Chart.js Rules、D3 Choropleth Rules |
| `art` | Art Guidance |

## 附：客户端中的相关文案

| 位置 | 文案 |
|---|---|
| `tool.visualizerReadMe.title` | 读取可视化指南 |
| `tool.visualizerReadMe.running` | 读取可视化指南中... |
| `tool.visualizerReadMe.done` | 已读取可视化指南 |
| `tool_executing.widget_guidelines` | 正在加载可视化指南 |
| `model_streaming.widget_guidelines` | 正在准备可视化指南 |
| `metaFold.summary.action.visualizeGuide` | 读取可视化指南 |
