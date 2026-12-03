# WorkBuddy 可视化实现层

> 提取自本机 WorkBuddy 客户端 `5.12.3`，`resources/app.asar`（176 MB）。
> 方式：定位 `VisualizerReadMe` 同级的沙箱渲染代码，解析模板字符串并还原 `\uXXXX`、`\n` 转义；CSS 保持原文未改动。
> 与 `WorkBuddy-可视化指南.md`（规范层）配套：那份讲「该怎么画」，这份是「引擎实际怎么实现」。

---

## 一、渲染链路

```
宿主 UI（React）
  │  收集当前主题的全部 CSS 变量 → vars 对象
  ▼
postMessage({ type: 'widget:theme', isDark, vars })
  │
  ▼
applyWidgetTheme(data)                     ← 沙箱内，见第五节
  ├─ 把 vars 逐条 setProperty 到 documentElement（并记住上一批，先清理）
  ├─ documentElement.setAttribute('data-widget-theme', 'dark' | 'light')
  ├─ documentElement.style.colorScheme = 'dark' | 'light'
  ├─ classList.toggle('dark', isDark)
  ├─ syncWidgetThemeStyleSheets()
  └─ dispatchEvent(new CustomEvent('widget:themechange'))
  │
  ▼
CSS 变量层（01）→ 色板身份层（02 的 .c-* + color-mix）→ 图形
  │
  ▼
reportHeight() → postMessage({ type: 'widget:resize', height }) → 宿主调整 iframe 高度
```

关键点：**主题不是靠媒体查询猜的，是宿主把变量值直接注入进来的**。`prefers-color-scheme` 只在变量还没到达时兜底（见 02 里的 `:root:not([data-widget-theme])`）。

---

## 二、五个 CSS 文件

| 文件 | 包内变量 | 角色 | 说明 |
|---|---|---|---|
| `01-root-vars.css` | `Z3`（`String.raw`） | 语义变量 | `:root` 上把 `--background`/`--foreground`/`--viz-series-1..9` 等映射到宿主 token，九色用 `light-dark()` 成对声明 |
| `02-widget-base.css` | `a6` | 基础样式 + 色板身份 | `.sr-only` `.t` `.ts` `.th` `.box` `.arr` `.leader` `.node` `.c-*`；**当前主力版**，色值全部由变量派生 |
| `03-root-typography.css` | `o6` | 字体与圆角 | `--font-sans` / `--font-serif` / `--font-mono`、`--border-radius-sm..xl` |
| `04-theme-static.css` | `Ng` | 九色 hex 静态版 | 每个 `.c-*` 直接写死浅色值，深色靠 `.dark` 祖先类 + `@media (prefers-color-scheme: dark)` 双路覆盖 |
| `05-theme-static-root.css` | `Pg` | 基础色静态版 | `--color-background-*` / `--color-text-*` / `--color-border-*` 的浅深两套 hex |

01/02 与 04/05 是**同一件事的两代写法**。02 的注释里写得很直白：

> 色板类只挂身份，色值统一由 `--viz-series-*` 派生，不再有第二份九色 hex。
> 底色用同色 14% 透明叠在宿主背景上：浅色底下自动淡、深色底下自动深，
> 所以原先 `.dark` 与 `prefers-color-scheme` 两套覆盖都可以删掉。

旧版（04/05）仍在包内，大概率是降级/兼容路径，但我不确定运行时实际命中哪一个——这点需要实测才敢下结论。

---

## 三、九色对照表

`border` 在浅色与深色下取同一个值，只有 `bg / text / sub` 翻转。

| 身份 | 系列槽 | 浅 主色 | 深 主色 | 浅 bg | 浅 text | 浅 sub | 深 bg | 深 text | 深 sub |
|---|---|---|---|---|---|---|---|---|---|
| blue | 1 | `#378ADD` | `#85B7EB` | `#E6F1FB` | `#042C53` | `#1B5C99` | `#042C53` | `#E6F1FB` | `#90C4F0` |
| teal | 2 | `#1D9E75` | `#5DCAA5` | `#E1F5EE` | `#04342C` | `#0F6E56` | `#04342C` | `#E1F5EE` | `#7DDDC0` |
| coral | 3 | `#D85A30` | `#F0997B` | `#FAECE7` | `#4A1B0C` | `#9B3318` | `#4A1B0C` | `#FAECE7` | `#F0A080` |
| purple | 4 | `#7F77DD` | `#AFA9EC` | `#EEEDFE` | `#26215C` | `#534AB7` | `#26215C` | `#EEEDFE` | `#B8B4F5` |
| pink | 5 | `#D4537E` | `#ED93B1` | `#FBEAF0` | `#4B1528` | `#9C2D56` | `#4B1528` | `#FBEAF0` | `#F0A0C0` |
| amber | 6 | `#BA7517` | `#EF9F27` | `#FAEEDA` | `#412402` | `#7A4A10` | `#412402` | `#FAEEDA` | `#E0A860` |
| green | 7 | `#639922` | `#97C459` | `#EAF3DE` | `#173404` | `#3A6B10` | `#173404` | `#EAF3DE` | `#A0D060` |
| red | 8 | `#E24B4A` | `#F09595` | `#FCEBEB` | `#501313` | `#9B2222` | `#501313` | `#FCEBEB` | `#F09090` |
| gray | 9 | `#888780` | `#B4B2A9` | `#F1EFE8` | `#2C2C2A` | `#5C5C5A` | `#2C2C2A` | `#F1EFE8` | `#B8B6B0` |

状态色不另立色板，直接复用：`--status-info` = 1、`success` = 7、`warning` = 6、`danger` = 8，`-surface` 用 12% 混合（01 文件末尾）。

---

## 四、四个值得注意的实现细节

**1. 底色不是一个颜色，是一个公式**

```css
--node-bg: color-mix(in srgb, var(--node-accent) 14%, transparent);
--node-border: var(--node-accent);
--node-text: color-mix(in srgb, var(--node-accent) 24%, var(--foreground));
--node-text-sub: color-mix(in srgb, var(--node-accent) 56%, var(--foreground));
```

同一份 SVG 在浅色和深色下都不用改，因为透明度叠在各自的宿主背景上自动成立。这是「一套色值吃两种主题」的关键。

**2. `#root` 提权 + `!important` 是为了防模型**

```css
#root .c-blue .box { fill: var(--node-bg) !important; stroke: var(--node-border) !important; }
```

注释原话：「避免模型为了'补齐未定义 class'而在 SVG `<defs><style>` 中重复声明浅色 fill，导致同一份图在暗黑模式下仍显示浅色节点」。这是被真实错误逼出来的补丁。

**3. 有一整段"旧 hex 归位"选择器**

```css
#root rect[fill="#444441" i] { fill: color-mix(in srgb, var(--viz-series-9) 14%, transparent) !important; }
#root rect[fill="#085041" i] { fill: color-mix(in srgb, var(--viz-series-2) 14%, transparent) !important; }
```

历史模型输出过硬编码的暗色色板，实现层不去删，而是**认领**：把这些旧值映射回 9 号灰和 2 号青绿身份，再用统一公式派生。注释写的是「本层不持有任何色值、也不带主题分支」。

**4. SVG 里圆角用 `rx` 属性，不是 `border-radius`**

```css
.box { fill: var(--color-background-secondary); stroke: var(--color-border-tertiary); stroke-width: 1; rx: 6; }
```

`rx` 作为 CSS 几何属性写在样式表里，省掉每个 `<rect>` 都写一遍。

---

## 五、运行时 JS 摘录

### 5.1 主题注入 `applyWidgetTheme`

```js
function applyWidgetTheme(data) {
    var prevInjected = window.__widgetInjectedThemeVars || [];
    for (var pi = 0; pi < prevInjected.length; pi++) {
        document.documentElement.style.removeProperty(prevInjected[pi]);
    }

    var vars = data.vars || {};
    var style = document.documentElement.style;
    var nextInjected = [];
    for (var k in vars) {
        if (vars.hasOwnProperty(k)) {
            style.setProperty(k, vars[k]);
            nextInjected.push(k);
        }
    }
    window.__widgetInjectedThemeVars = nextInjected;

    widgetHostThemeIsDark = !!data.isDark;
    document.documentElement.setAttribute('data-widget-theme', widgetHostThemeIsDark ? 'dark' : 'light');
    document.documentElement.style.colorScheme = widgetHostThemeIsDark ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', widgetHostThemeIsDark);
    syncWidgetThemeStyleSheets();

    window.__widgetTheme = { isDark: widgetHostThemeIsDark, vars: vars };
    notifyWidgetThemeMediaQueries();
    try {
        window.dispatchEvent(new CustomEvent('widget:themechange', { detail: window.__widgetTheme }));
    } catch (_themeEventError) {
        // CustomEvent 不可用时仍保留 matchMedia 与 CSS 主题同步。
    }
}
```

注意它**先删上一批再写新一批**——切换主题时不会残留旧变量。

### 5.2 高度回传

```js
function reportHeight() {
    if (!root || !heightReportReady) return;
    var h = Math.ceil(root.getBoundingClientRect().height);
    h = Math.min(Math.max(h, MIN_WIDGET_HEIGHT), MAX_WIDGET_HEIGHT);
    if (h !== lastHeight && h > 0) {
        lastHeight = h;
        parent.postMessage({ type: 'widget:resize', height: h }, '*');
    }
}
```

`MIN_WIDGET_HEIGHT = 20`，上限由宿主注入。旁边还有一套"高度接受策略"（对增长量做阈值和连续次数限制），作用是在流式渲染时压住高度抖动。

### 5.3 沙箱 CSP

```js
const u = nonce ? `'nonce-${nonce}'` : `'unsafe-inline'`;
const allow = `cdnjs.cloudflare.com esm.sh cdn.jsdelivr.net unpkg.com *.tencent.com *.myqcloud.com`;
[
  `default-src 'none'`,
  `script-src ${u} 'unsafe-eval' blob: ${cdnHosts}`,
  `style-src 'unsafe-inline'`,
  `img-src data: blob: ${cdnHosts}`,
  `font-src ${cdnHosts}`,
  `connect-src ${cdnHosts}`
].join(`; `)
```

`default-src 'none'` 起步，脚本必须带 nonce。注意**实现比指南宽**：指南只说 4 个 CDN，实现另外放行了 `*.tencent.com` 和 `*.myqcloud.com`。

### 5.4 假的 `matchMedia`

沙箱重写了 `window.matchMedia`：凡是查询 `prefers-color-scheme` 的，都转到宿主主题上，并自己维护 `onchange` 的注册/注销与去重。这样第三方库（Chart.js、D3 之类）里写的 `prefers-color-scheme` 判断会跟着宿主走，而不是跟系统走。这就是为什么主题切换后图表能重绘。

---

## 六、与指南的对应关系

| 指南里的规定 | 实现层的落地方式 |
|---|---|
| 颜色只能引用语义变量，不许写死 | 01 提供 `light-dark()` 变量；02 用 `color-mix` 派生，全程无色值 |
| 只有九种颜色身份 | `.c-blue` … `.c-gray` 九个类，每个只声明 `--node-accent` |
| 节点底色/边框/文字三件套 | `--node-bg` / `--node-border` / `--node-text`(+`-sub`) 四个变量 |
| 主题切换后图表要重绘 | `widget:themechange` 事件 + 重写的 `matchMedia` |
| 字号只有 14/13/12 三档、字重 400/500 | `.th` 500、`.t`/`.ts` 400，字号 14/14/12 |
| `viewBox 0 0 680 H`、安全区 40–640 | 纯约定，样式层不管，靠生成时遵守 |

---

## 七、复现方式

```bash
# 定位（版本变了偏移就失效，需重新 grep）
grep -a -o -b "Visualizer Core Design System" app.asar      # 指南正文，约 20807591
grep -a -o -b "\-\-viz-series-1:" app.asar                   # 主题变量，约 113197167
grep -a -o -b "function applyWidgetTheme" app.asar           # 主题注入，约 113209345
```

提取脚本与中间产物在会话工作区的 `_tools/` 目录：`extract_runtime_css.py`（主题变量）、`extract_impl.py`（四段样式表）、`extract_js_fns.py`（运行时函数），原始转储在 `_tools/_dumps/`。
