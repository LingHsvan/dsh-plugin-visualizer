window.__ModuleLoader__.load({ id: "dsh-plugin-visualizer", factory: (require) => { var module = { exports: {} }; var exports = module.exports;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// src/client/GuideToolView.tsx
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/locales.ts
var React = __toESM(require("react"), 1);
var VISUALIZER_LOCALE_NS = "visualizer";
var EN_DICT = {
  "guide.preparing": "Reading visualization guide...",
  "guide.done": "Read visualization guide",
  "guide.error": "Failed to read visualization guide",
  "widget.defaultTitle": "Inline visualization widget",
  "widget.preparing": "Generating visualization",
  "widget.done": "Generated visualization",
  "widget.stopped": "Stopped visualization generation",
  "widget.error": "Failed to generate visualization"
};
var ZH_DICT = {
  "guide.preparing": "\u8BFB\u53D6\u53EF\u89C6\u5316\u6307\u5357\u4E2D...",
  "guide.done": "\u5DF2\u8BFB\u53D6\u53EF\u89C6\u5316\u6307\u5357",
  "guide.error": "\u8BFB\u53D6\u53EF\u89C6\u5316\u6307\u5357\u5931\u8D25",
  "widget.defaultTitle": "\u5185\u8054\u53EF\u89C6\u5316\u7EC4\u4EF6",
  "widget.preparing": "\u6B63\u5728\u751F\u6210\u53EF\u89C6\u5316\u7EC4\u4EF6",
  "widget.done": "\u5DF2\u751F\u6210\u53EF\u89C6\u5316\u7EC4\u4EF6",
  "widget.stopped": "\u5DF2\u505C\u6B62\u751F\u6210\u53EF\u89C6\u5316\u7EC4\u4EF6",
  "widget.error": "\u751F\u6210\u53EF\u89C6\u5316\u7EC4\u4EF6\u5931\u8D25"
};
var VISUALIZER_LOCALE_DICTS = {
  en: EN_DICT,
  zh: ZH_DICT
};
function detectLocaleTag(localeService) {
  const active = localeService?.getSnapshot?.()?.active?.toLowerCase();
  if (active) {
    return active.startsWith("zh") ? "zh" : "en";
  }
  const docLang = typeof document !== "undefined" ? document.documentElement?.lang?.toLowerCase() : void 0;
  if (docLang) {
    return docLang.startsWith("zh") ? "zh" : "en";
  }
  const navLang = typeof navigator !== "undefined" ? navigator.language?.toLowerCase() : void 0;
  if (navLang) {
    return navLang.startsWith("zh") ? "zh" : "en";
  }
  return "zh";
}
function translateVisualizer(key, localeService) {
  const tag = detectLocaleTag(localeService);
  return tag === "en" ? EN_DICT[key] : ZH_DICT[key];
}
function useVisualizerTranslator(localeService) {
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => {
    if (!localeService || typeof localeService.subscribe !== "function") return;
    return localeService.subscribe(() => {
      setRevision((prev) => prev + 1);
    });
  }, [localeService]);
  const bound = React.useMemo(
    () => localeService && typeof localeService.bind === "function" ? localeService.bind(VISUALIZER_LOCALE_NS) : void 0,
    [localeService]
  );
  return React.useCallback(
    (key) => {
      void revision;
      if (bound) {
        const resolved = bound(key);
        if (resolved && resolved !== key) return resolved;
      }
      return translateVisualizer(key, localeService);
    },
    [bound, localeService, revision]
  );
}

// src/client/GuideToolView.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function extractModuleList(props) {
  const fromArgs = props.block.args.value("modules");
  let candidate = fromArgs;
  if (candidate === void 0 && props.phase === "result" && props.block.call?.argsRaw) {
    try {
      const parsed = JSON.parse(props.block.call.argsRaw);
      candidate = parsed.modules;
    } catch {
      candidate = void 0;
    }
  }
  if (!Array.isArray(candidate)) return [];
  return candidate.filter((item) => typeof item === "string" && item.trim().length > 0);
}
function extractResultText(props, fallbackError) {
  if (props.phase !== "result") return "";
  const parts = [];
  for (const item of props.block.content) {
    if (item && item.type === "text" && typeof item.text === "string") {
      parts.push(item.text);
    }
  }
  const joined = parts.join("\n").trim();
  if (joined) return joined;
  if (props.block.isError) {
    return props.block.error?.reason ?? fallbackError;
  }
  return "";
}
function GuideToolView(props) {
  const { expanded, toggle } = props.useDisclosure();
  const t = useVisualizerTranslator(props.localeService);
  const modules = extractModuleList(props);
  const guideText = extractResultText(props, t("guide.error"));
  const isRunning = props.phase === "preparing" || props.phase === "start";
  const isError = props.phase === "result" && props.block.isError;
  const title = isRunning ? t("guide.preparing") : isError ? t("guide.error") : t("guide.done");
  const moduleTags = modules.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-visualizer-guide-tags", children: modules.map((mod) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dsh-visualizer-guide-tag", children: mod }, mod)) }) : null;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    import_dsh_client_ui_primitives.DisclosureRow,
    {
      icon: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_dsh_client_ui_primitives.IconLayersOutlineRegular, { size: 16 }),
      title,
      open: expanded,
      expandable: guideText.length > 0,
      onToggle: toggle,
      running: isRunning,
      expandOnRowClick: true,
      keepContentWhenOpen: true,
      collapsedContent: moduleTags,
      children: guideText.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dsh-visualizer-guide-body", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "dsh-visualizer-guide-pre", children: guideText }) }) : null
    }
  );
}

// src/client/styles.ts
var VISUALIZER_STYLE_TEXT = `
.dsh-visualizer-guide-tags {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
}

.dsh-visualizer-guide-tag {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  height: 18px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1;
  color: var(--dsw-alias-label-secondary, #555);
  background: var(--dsw-alias-bg-module-platform, rgba(128, 128, 128, 0.1));
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
}

.dsh-visualizer-guide-body {
  margin: 4px 0 6px 24px;
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.2));
  border-radius: 8px;
  background: var(--dsw-alias-bg-module-platform, transparent);
  overflow: hidden;
}

.dsh-visualizer-guide-pre {
  margin: 0;
  padding: 10px 12px;
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 1.55;
  color: var(--dsw-alias-label-secondary, #555);
}

.dsh-visualizer-widget-title-tag {
  display: inline-block;
  margin-left: 6px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-tertiary, #888);
  font-size: inherit;
  line-height: inherit;
  vertical-align: bottom;
}

.dsh-visualizer-chat-node {
  width: 100%;
  min-width: 0;
  margin: 4px 0;
}

.dsh-visualizer-widget-shell {
  width: 100%;
  min-width: 0;
  background: transparent;
  border: none;
  padding: 0;
  margin: 0;
}

.dsh-visualizer-widget-frame {
  display: block;
  width: 100%;
  border: none;
  background: transparent;
  overflow: hidden;
}

.dsh-visualizer-widget-error {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary, #666);
  border: 0.5px solid var(--dsw-alias-border-l2, rgba(128, 128, 128, 0.25));
  border-radius: 8px;
}
`;
var VISUALIZER_PLUGIN_ID = "dsh-plugin-visualizer";
function mountPluginStyles() {
  if (typeof document === "undefined" || !document.head) {
    return () => {
    };
  }
  const selector = `style[data-plugin="${VISUALIZER_PLUGIN_ID}"]`;
  const existing = document.head.querySelector(selector);
  if (existing) {
    existing.textContent = VISUALIZER_STYLE_TEXT;
    return () => {
      existing.remove();
    };
  }
  const styleEl = document.createElement("style");
  styleEl.setAttribute("data-plugin", VISUALIZER_PLUGIN_ID);
  styleEl.textContent = VISUALIZER_STYLE_TEXT;
  document.head.appendChild(styleEl);
  return () => {
    styleEl.remove();
  };
}

// src/widget-record.ts
var PLUGIN_WIDGET_EVENT_TYPE = "plugin:visualizer/widget";
function isVisualizerWidgetRecord(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const obj = value;
  if (typeof obj.id !== "string" || obj.id.trim().length === 0) {
    return false;
  }
  if (typeof obj.title !== "string" || obj.title.trim().length === 0) {
    return false;
  }
  if (typeof obj.widget_code !== "string" || obj.widget_code.trim().length === 0) {
    return false;
  }
  if (obj.turn !== void 0 && (typeof obj.turn !== "number" || !Number.isFinite(obj.turn))) {
    return false;
  }
  if (obj.callId !== void 0 && typeof obj.callId !== "string") {
    return false;
  }
  if (obj.cwd !== void 0 && typeof obj.cwd !== "string") {
    return false;
  }
  return true;
}

// src/client/turn-widgets.ts
var VISUALIZER_NODE_KIND = "visualizer-widget";
function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readTurnNumber(data) {
  if (!isPlainObject(data)) return void 0;
  const turn = data.turn;
  return typeof turn === "number" && Number.isFinite(turn) ? turn : void 0;
}
function readToolResultMessage(data) {
  if (!isPlainObject(data)) return void 0;
  return isPlainObject(data.message) ? data.message : void 0;
}
function readToolResultCallId(message) {
  const source = isPlainObject(message.source) ? message.source : void 0;
  const callId = source?.callId;
  return typeof callId === "string" && callId.length > 0 ? callId : void 0;
}
function parseRenderWidgetArguments(raw) {
  if (typeof raw !== "string" || raw.length === 0) return void 0;
  try {
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return void 0;
    const title = typeof parsed.title === "string" ? parsed.title.trim() : "";
    const widgetCode = typeof parsed.widget_code === "string" ? parsed.widget_code : "";
    if (title.length === 0 || widgetCode.trim().length === 0) {
      return void 0;
    }
    return { title, widget_code: widgetCode };
  } catch {
    return void 0;
  }
}
var visualizerDefinition = {
  kind: VISUALIZER_NODE_KIND,
  target: "chat",
  match: (event) => {
    if (event.type === PLUGIN_WIDGET_EVENT_TYPE) {
      if (!isVisualizerWidgetRecord(event.data)) return null;
      const id = event.data.callId ? `call:${event.data.callId}` : event.data.id;
      return { id, role: "start" };
    }
    if (event.type === "tool/call") {
      if (!isPlainObject(event.data) || event.data.name !== "render_widget") return null;
      const callId = event.data.callId;
      if (typeof callId !== "string" || callId.length === 0) return null;
      return { id: `call:${callId}`, role: "start" };
    }
    if (event.type === "tool/result" && (event.surfaceOp === void 0 || event.surfaceOp === "append")) {
      const message = readToolResultMessage(event.data);
      const callId = message ? readToolResultCallId(message) : void 0;
      return callId ? { id: `call:${callId}`, role: "update" } : null;
    }
    return null;
  },
  start: (context, match) => {
    if (match.event.type === PLUGIN_WIDGET_EVENT_TYPE && isVisualizerWidgetRecord(match.event.data)) {
      return {
        id: context.id,
        ...match.event.data.callId ? { callId: match.event.data.callId } : {},
        anchorSeq: match.event.seq,
        record: match.event.data
      };
    }
    if (match.event.type === "tool/call" && isPlainObject(match.event.data)) {
      const parsed = parseRenderWidgetArguments(match.event.data.arguments);
      return {
        id: context.id,
        callId: String(match.event.data.callId),
        anchorSeq: match.event.seq,
        ...parsed ? { pending: parsed } : {}
      };
    }
    throw new Error("visualizer widget node requires a widget event or render_widget call");
  },
  update: (context, match) => {
    if (match.event.type === PLUGIN_WIDGET_EVENT_TYPE && isVisualizerWidgetRecord(match.event.data)) {
      return {
        ...context.state,
        anchorSeq: match.event.seq,
        record: match.event.data
      };
    }
    if (match.event.type === "tool/result") {
      if (context.state.record) return context.state;
      const message = readToolResultMessage(match.event.data);
      if (!message || message.isError === true || !context.state.pending) {
        return context.state;
      }
      const turn = readTurnNumber(match.event.data);
      return {
        ...context.state,
        anchorSeq: match.event.seq,
        record: {
          id: context.id,
          ...typeof turn === "number" ? { turn } : {},
          ...context.state.callId ? { callId: context.state.callId } : {},
          title: context.state.pending.title,
          widget_code: context.state.pending.widget_code
        }
      };
    }
    return context.state;
  },
  buildViewNode: (context) => {
    if (!context.state?.record) return null;
    return {
      key: context.key,
      kind: VISUALIZER_NODE_KIND,
      id: context.id,
      target: "chat",
      anchorSeq: context.state.anchorSeq,
      location: context.start?.location ?? context.matches[0]?.location ?? { kind: "unresolved" },
      visibility: "visible",
      groupTree: "turn",
      data: context.state.record
    };
  }
};

// src/client/WidgetSandbox.tsx
var React2 = __toESM(require("react"), 1);

// assets/05-theme-static-root.css
var theme_static_root_default = "\n:root {\n    /* \u80CC\u666F\u8272 */\n    --color-background-primary: #ffffff;\n    --color-background-secondary: #f5f5f5;\n    --color-background-tertiary: #ebebeb;\n\n    /* \u6587\u672C\u8272 */\n    --color-text-primary: #1a1a1a;\n    --color-text-secondary: #666666;\n    --color-text-tertiary: #999999;\n\n    /* \u8FB9\u6846\u8272 */\n    --color-border-primary: rgba(0, 0, 0, 0.4);\n    --color-border-secondary: rgba(0, 0, 0, 0.3);\n    --color-border-tertiary: rgba(0, 0, 0, 0.15);\n\n    /* \u5B57\u4F53 */\n    --font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;\n    --font-serif: Georgia, 'Times New Roman', serif;\n    --font-mono: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, monospace;\n\n    /* \u5706\u89D2 */\n    --border-radius-sm: 4px;\n    --border-radius-md: 8px;\n    --border-radius-lg: 12px;\n    --border-radius-xl: 16px;\n}\n\n.dark {\n    --color-background-primary: #1a1a1a;\n    --color-background-secondary: #2a2a2a;\n    --color-background-tertiary: #333333;\n\n    --color-text-primary: #e0e0e0;\n    --color-text-secondary: #a0a0a0;\n    --color-text-tertiary: #707070;\n\n    --color-border-primary: rgba(255, 255, 255, 0.4);\n    --color-border-secondary: rgba(255, 255, 255, 0.3);\n    --color-border-tertiary: rgba(255, 255, 255, 0.15);\n}\n";

// assets/03-root-typography.css
var root_typography_default = "\n:root {\n    /* \u5B57\u4F53 */\n    --font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;\n    --font-serif: Georgia, 'Times New Roman', serif;\n    --font-mono: 'SF Mono', Monaco, 'Cascadia Code', 'Roboto Mono', Consolas, monospace;\n\n    /* \u5706\u89D2 */\n    --border-radius-sm: 4px;\n    --border-radius-md: 8px;\n    --border-radius-lg: 12px;\n    --border-radius-xl: 16px;\n}\n";

// assets/01-root-vars.css
var root_vars_default = "\n:root:not([data-widget-theme]) { color-scheme: light dark; }\n:root {\n  --background: var(--color-background-primary);\n  --foreground: var(--color-text-primary);\n  --card: var(--background); --card-foreground: var(--foreground);\n  --secondary: var(--color-background-secondary); --secondary-foreground: var(--foreground);\n  --muted: var(--color-background-secondary); --muted-foreground: var(--color-text-secondary);\n  --border: var(--color-border-tertiary);\n  --viz-series-1: light-dark(#378add, #85b7eb);\n  --viz-series-2: light-dark(#1d9e75, #5dcaa5);\n  --viz-series-3: light-dark(#d85a30, #f0997b);\n  --viz-series-4: light-dark(#7f77dd, #afa9ec);\n  --viz-series-5: light-dark(#d4537e, #ed93b1);\n  --viz-series-6: light-dark(#ba7517, #ef9f27);\n  --viz-series-7: light-dark(#639922, #97c459);\n  --viz-series-8: light-dark(#e24b4a, #f09595);\n  --viz-series-9: light-dark(#888780, #b4b2a9);\n  --status-info: var(--viz-series-1);\n  --status-success: var(--viz-series-7);\n  --status-warning: var(--viz-series-6);\n  --status-danger: var(--viz-series-8);\n  --status-info-surface: color-mix(in srgb, var(--status-info) 12%, var(--background));\n  --status-success-surface: color-mix(in srgb, var(--status-success) 12%, var(--background));\n  --status-warning-surface: color-mix(in srgb, var(--status-warning) 12%, var(--background));\n  --status-danger-surface: color-mix(in srgb, var(--status-danger) 12%, var(--background));\n}\n";

// assets/02-widget-base.css
var widget_base_default = '\n/* \u8F85\u52A9\u529F\u80FD\u7C7B\uFF1Aclass \u540D\u672C\u8EAB\u6CA1\u6709\u9690\u85CF\u6548\u679C\uFF0Ciframe \u4E5F\u4E0D\u4F1A\u7EE7\u627F\u5BBF\u4E3B\u6837\u5F0F\u3002 */\n.sr-only {\n    position: absolute;\n    width: 1px;\n    height: 1px;\n    padding: 0;\n    margin: -1px;\n    overflow: hidden;\n    clip: rect(0, 0, 0, 0);\n    white-space: nowrap;\n    border: 0;\n}\n\n/* \u6587\u672C\u7C7B */\n.t { font-family: var(--font-sans, system-ui, -apple-system, sans-serif); font-size: 14px; fill: var(--color-text-primary, currentColor); }\n.ts { font-family: var(--font-sans, system-ui, -apple-system, sans-serif); font-size: 12px; fill: var(--color-text-secondary, currentColor); }\n.th { font-family: var(--font-sans, system-ui, -apple-system, sans-serif); font-size: 14px; font-weight: 500; fill: var(--color-text-primary, currentColor); }\n\n/* \u5BB9\u5668\u7C7B */\n.box { fill: var(--color-background-secondary); stroke: var(--color-border-tertiary); stroke-width: 1; rx: 6; }\n.node { cursor: pointer; }\n.node:hover .box { fill: var(--color-background-tertiary) !important; }\n\n/* \u7EBF\u6761\u7C7B */\n.arr { stroke: var(--color-text-secondary) !important; stroke-width: 1.5; fill: none !important; marker-end: url(#arrowhead); }\n.leader { stroke: var(--color-border-tertiary) !important; stroke-width: 0.5; stroke-dasharray: 4 2; fill: none !important; }\n\n/*\n * \u8272\u677F\u7C7B\u53EA\u6302\u8EAB\u4EFD\uFF0C\u8272\u503C\u7EDF\u4E00\u7531 --viz-series-* \u6D3E\u751F\uFF0C\u4E0D\u518D\u6709\u7B2C\u4E8C\u4EFD\u4E5D\u8272 hex\u3002\n * \u5E95\u8272\u7528\u540C\u8272 14% \u900F\u660E\u53E0\u5728\u5BBF\u4E3B\u80CC\u666F\u4E0A\uFF1A\u6D45\u8272\u5E95\u4E0B\u81EA\u52A8\u6DE1\u3001\u6DF1\u8272\u5E95\u4E0B\u81EA\u52A8\u6DF1\uFF0C\n * \u6240\u4EE5\u539F\u5148 .dark \u4E0E prefers-color-scheme \u4E24\u5957\u8986\u76D6\u90FD\u53EF\u4EE5\u5220\u6389\u3002\n * \u8FB9\u6846\u53D6\u7CFB\u5217\u8272\u672C\u8EAB\uFF0C\u6587\u5B57\u4E0E\u6B21\u7EA7\u6587\u5B57\u7528\u7CFB\u5217\u8272\u63BA\u9875\u9762\u524D\u666F\u8272\u3002\n */\n.c-purple { --node-accent: var(--viz-series-4); }\n.c-teal   { --node-accent: var(--viz-series-2); }\n.c-coral  { --node-accent: var(--viz-series-3); }\n.c-pink   { --node-accent: var(--viz-series-5); }\n.c-gray   { --node-accent: var(--viz-series-9); }\n.c-blue   { --node-accent: var(--viz-series-1); }\n.c-green  { --node-accent: var(--viz-series-7); }\n.c-amber  { --node-accent: var(--viz-series-6); }\n.c-red    { --node-accent: var(--viz-series-8); }\n\n.c-purple, .c-teal, .c-coral,\n.c-pink, .c-gray, .c-blue,\n.c-green, .c-amber, .c-red {\n    --node-bg: color-mix(in srgb, var(--node-accent) 14%, transparent);\n    --node-border: var(--node-accent);\n    --node-text: color-mix(in srgb, var(--node-accent) 24%, var(--foreground));\n    --node-text-sub: color-mix(in srgb, var(--node-accent) 56%, var(--foreground));\n}\n\n/*\n * \u9884\u7F6E\u8272\u677F\u5C5E\u4E8E\u5BBF\u4E3B\u5951\u7EA6\u3002#root \u63D0\u5347\u4F18\u5148\u7EA7\uFF0C\u907F\u514D\u6A21\u578B\u4E3A\u4E86\u201C\u8865\u9F50\u672A\u5B9A\u4E49 class\u201D\u800C\u5728\n * SVG <defs><style> \u4E2D\u91CD\u590D\u58F0\u660E\u6D45\u8272 fill\uFF0C\u5BFC\u81F4\u540C\u4E00\u4EFD\u56FE\u5728\u6697\u9ED1\u6A21\u5F0F\u4E0B\u4ECD\u663E\u793A\u6D45\u8272\u8282\u70B9\u3002\n */\n#root .c-purple .box, #root .c-teal .box, #root .c-coral .box,\n#root .c-pink .box, #root .c-gray .box, #root .c-blue .box,\n#root .c-green .box, #root .c-amber .box, #root .c-red .box {\n    fill: var(--node-bg) !important; stroke: var(--node-border) !important;\n}\n#root .c-purple .t, #root .c-teal .t, #root .c-coral .t,\n#root .c-pink .t, #root .c-gray .t, #root .c-blue .t,\n#root .c-green .t, #root .c-amber .t, #root .c-red .t,\n#root .c-purple .th, #root .c-teal .th, #root .c-coral .th,\n#root .c-pink .th, #root .c-gray .th, #root .c-blue .th,\n#root .c-green .th, #root .c-amber .th, #root .c-red .th {\n    fill: var(--node-text) !important;\n}\n#root .c-purple .ts, #root .c-teal .ts, #root .c-coral .ts,\n#root .c-pink .ts, #root .c-gray .ts, #root .c-blue .ts,\n#root .c-green .ts, #root .c-amber .ts, #root .c-red .ts {\n    fill: var(--node-text-sub) !important;\n}\n\n/* \u6A21\u578B\u53EA\u7ED9\u8272\u677F class\u3001\u672A\u7ED9\u8BED\u4E49 class \u65F6\u7684\u539F\u751F SVG \u515C\u5E95\u3002 */\n#root .c-purple rect, #root .c-teal rect, #root .c-coral rect,\n#root .c-pink rect, #root .c-gray rect, #root .c-blue rect,\n#root .c-green rect, #root .c-amber rect, #root .c-red rect,\n#root .c-purple circle, #root .c-teal circle, #root .c-coral circle,\n#root .c-pink circle, #root .c-gray circle, #root .c-blue circle,\n#root .c-green circle, #root .c-amber circle, #root .c-red circle,\n#root .c-purple ellipse, #root .c-teal ellipse, #root .c-coral ellipse,\n#root .c-pink ellipse, #root .c-gray ellipse, #root .c-blue ellipse,\n#root .c-green ellipse, #root .c-amber ellipse, #root .c-red ellipse {\n    fill: var(--node-bg) !important; stroke: var(--node-border) !important;\n}\n#root .c-purple text, #root .c-teal text, #root .c-coral text,\n#root .c-pink text, #root .c-gray text, #root .c-blue text,\n#root .c-green text, #root .c-amber text, #root .c-red text {\n    fill: var(--node-text) !important;\n}\n\n/*\n * \u6A21\u578B\u53EF\u80FD\u5B8C\u5168\u7701\u7565\u8BED\u4E49 class\uFF0C\u76F4\u63A5\u628A\u65E7\u6697\u8272\u8272\u677F\u5199\u8FDB SVG presentation attributes\u3002\n * \u672C\u6BB5\u53EA\u505A\u300C\u5F52\u4F4D\u300D\uFF1A\u5DE6\u4FA7\u662F\u6A21\u578B\u5F53\u5E74\u5199\u6B7B\u7684\u65E7\u503C\uFF0C\u53F3\u4FA7\u628A\u5B83\u4EEC\u8BA4\u6210\u7070\u8272\uFF089 \u53F7\uFF09\u4E0E\u9752\u7EFF\u8272\n * \uFF082 \u53F7\uFF09\u4E24\u4E2A\u8EAB\u4EFD\uFF0C\u518D\u7528\u548C .c-* \u5B8C\u5168\u76F8\u540C\u7684\u516C\u5F0F\u4ECE --viz-series-* \u6D3E\u751F\u51FA\u6765\u3002\n * \u56E0\u6B64\u672C\u5C42\u4E0D\u6301\u6709\u4EFB\u4F55\u8272\u503C\u3001\u4E5F\u4E0D\u5E26\u4E3B\u9898\u5206\u652F\u2014\u2014\u6DF1\u6D45\u4E00\u5F8B\u7531 color-scheme \u5728\u6E32\u67D3\u65F6\u51B3\u5B9A\uFF0C\n * \u540C\u4E00\u4EFD\u56FE\u5728\u4E24\u79CD\u4E3B\u9898\u4E0B\u5404\u81EA\u6210\u7ACB\u3002\n */\n#root rect[fill="#444441" i],\n#root circle[fill="#444441" i],\n#root ellipse[fill="#444441" i] {\n    fill: color-mix(in srgb, var(--viz-series-9) 14%, transparent) !important;\n}\n#root rect[stroke="#D3D1C7" i],\n#root circle[stroke="#D3D1C7" i],\n#root ellipse[stroke="#D3D1C7" i] {\n    stroke: var(--viz-series-9) !important;\n}\n#root text[fill="#F1EFE8" i] {\n    fill: color-mix(in srgb, var(--viz-series-9) 24%, var(--foreground)) !important;\n}\n#root text[fill="#B4B2A9" i] {\n    fill: color-mix(in srgb, var(--viz-series-9) 56%, var(--foreground)) !important;\n}\n#root rect[fill="#085041" i],\n#root circle[fill="#085041" i],\n#root ellipse[fill="#085041" i] {\n    fill: color-mix(in srgb, var(--viz-series-2) 14%, transparent) !important;\n}\n#root rect[stroke="#9FE1CB" i],\n#root circle[stroke="#9FE1CB" i],\n#root ellipse[stroke="#9FE1CB" i] {\n    stroke: var(--viz-series-2) !important;\n}\n#root text[fill="#E1F5EE" i] {\n    fill: color-mix(in srgb, var(--viz-series-2) 24%, var(--foreground)) !important;\n}\n#root text[fill="#9FE1CB" i] {\n    fill: color-mix(in srgb, var(--viz-series-2) 56%, var(--foreground)) !important;\n}\n';

// virtual-morphdom:virtual:morphdom
var virtual_morphdom_default = '(()=>{var __create=Object.create;var __defProp=Object.defineProperty;var __getOwnPropDesc=Object.getOwnPropertyDescriptor;var __getOwnPropNames=Object.getOwnPropertyNames;var __getProtoOf=Object.getPrototypeOf,__hasOwnProp=Object.prototype.hasOwnProperty;var __commonJS=(cb,mod)=>function(){return mod||(0,cb[__getOwnPropNames(cb)[0]])((mod={exports:{}}).exports,mod),mod.exports};var __copyProps=(to,from,except,desc)=>{if(from&&typeof from=="object"||typeof from=="function")for(let key of __getOwnPropNames(from))!__hasOwnProp.call(to,key)&&key!==except&&__defProp(to,key,{get:()=>from[key],enumerable:!(desc=__getOwnPropDesc(from,key))||desc.enumerable});return to};var __toESM=(mod,isNodeMode,target)=>(target=mod!=null?__create(__getProtoOf(mod)):{},__copyProps(isNodeMode||!mod||!mod.__esModule?__defProp(target,"default",{value:mod,enumerable:!0}):target,mod));var require_morphdom=__commonJS({"node_modules/morphdom/dist/morphdom.js"(exports,module){"use strict";var DOCUMENT_FRAGMENT_NODE=11;function morphAttrs(fromNode,toNode){var toNodeAttrs=toNode.attributes,attr,attrName,attrNamespaceURI,attrValue,fromValue;if(!(toNode.nodeType===DOCUMENT_FRAGMENT_NODE||fromNode.nodeType===DOCUMENT_FRAGMENT_NODE)){for(var i=toNodeAttrs.length-1;i>=0;i--)attr=toNodeAttrs[i],attrName=attr.name,attrNamespaceURI=attr.namespaceURI,attrValue=attr.value,attrNamespaceURI?(attrName=attr.localName||attrName,fromValue=fromNode.getAttributeNS(attrNamespaceURI,attrName),fromValue!==attrValue&&(attr.prefix==="xmlns"&&(attrName=attr.name),fromNode.setAttributeNS(attrNamespaceURI,attrName,attrValue))):(fromValue=fromNode.getAttribute(attrName),fromValue!==attrValue&&fromNode.setAttribute(attrName,attrValue));for(var fromNodeAttrs=fromNode.attributes,d=fromNodeAttrs.length-1;d>=0;d--)attr=fromNodeAttrs[d],attrName=attr.name,attrNamespaceURI=attr.namespaceURI,attrNamespaceURI?(attrName=attr.localName||attrName,toNode.hasAttributeNS(attrNamespaceURI,attrName)||fromNode.removeAttributeNS(attrNamespaceURI,attrName)):toNode.hasAttribute(attrName)||fromNode.removeAttribute(attrName)}}var range,NS_XHTML="http://www.w3.org/1999/xhtml",doc=typeof document>"u"?void 0:document,HAS_TEMPLATE_SUPPORT=!!doc&&"content"in doc.createElement("template"),HAS_RANGE_SUPPORT=!!doc&&doc.createRange&&"createContextualFragment"in doc.createRange();function createFragmentFromTemplate(str){var template=doc.createElement("template");return template.innerHTML=str,template.content.childNodes[0]}function createFragmentFromRange(str){range||(range=doc.createRange(),range.selectNode(doc.body));var fragment=range.createContextualFragment(str);return fragment.childNodes[0]}function createFragmentFromWrap(str){var fragment=doc.createElement("body");return fragment.innerHTML=str,fragment.childNodes[0]}function toElement(str){return str=str.trim(),HAS_TEMPLATE_SUPPORT?createFragmentFromTemplate(str):HAS_RANGE_SUPPORT?createFragmentFromRange(str):createFragmentFromWrap(str)}function compareNodeNames(fromEl,toEl){var fromNodeName=fromEl.nodeName,toNodeName=toEl.nodeName,fromCodeStart,toCodeStart;return fromNodeName===toNodeName?!0:(fromCodeStart=fromNodeName.charCodeAt(0),toCodeStart=toNodeName.charCodeAt(0),fromCodeStart<=90&&toCodeStart>=97?fromNodeName===toNodeName.toUpperCase():toCodeStart<=90&&fromCodeStart>=97?toNodeName===fromNodeName.toUpperCase():!1)}function createElementNS(name,namespaceURI){return!namespaceURI||namespaceURI===NS_XHTML?doc.createElement(name):doc.createElementNS(namespaceURI,name)}function moveChildren(fromEl,toEl){for(var curChild=fromEl.firstChild;curChild;){var nextChild=curChild.nextSibling;toEl.appendChild(curChild),curChild=nextChild}return toEl}function syncBooleanAttrProp(fromEl,toEl,name){fromEl[name]!==toEl[name]&&(fromEl[name]=toEl[name],fromEl[name]?fromEl.setAttribute(name,""):fromEl.removeAttribute(name))}var specialElHandlers={OPTION:function(fromEl,toEl){var parentNode=fromEl.parentNode;if(parentNode){var parentName=parentNode.nodeName.toUpperCase();parentName==="OPTGROUP"&&(parentNode=parentNode.parentNode,parentName=parentNode&&parentNode.nodeName.toUpperCase()),parentName==="SELECT"&&!parentNode.hasAttribute("multiple")&&(fromEl.hasAttribute("selected")&&!toEl.selected&&(fromEl.setAttribute("selected","selected"),fromEl.removeAttribute("selected")),parentNode.selectedIndex=-1)}syncBooleanAttrProp(fromEl,toEl,"selected")},INPUT:function(fromEl,toEl){syncBooleanAttrProp(fromEl,toEl,"checked"),syncBooleanAttrProp(fromEl,toEl,"disabled"),fromEl.value!==toEl.value&&(fromEl.value=toEl.value),toEl.hasAttribute("value")||fromEl.removeAttribute("value")},TEXTAREA:function(fromEl,toEl){var newValue=toEl.value;fromEl.value!==newValue&&(fromEl.value=newValue);var firstChild=fromEl.firstChild;if(firstChild){var oldValue=firstChild.nodeValue;if(oldValue==newValue||!newValue&&oldValue==fromEl.placeholder)return;firstChild.nodeValue=newValue}},SELECT:function(fromEl,toEl){if(!toEl.hasAttribute("multiple")){for(var selectedIndex=-1,i=0,curChild=fromEl.firstChild,optgroup,nodeName;curChild;)if(nodeName=curChild.nodeName&&curChild.nodeName.toUpperCase(),nodeName==="OPTGROUP")optgroup=curChild,curChild=optgroup.firstChild,curChild||(curChild=optgroup.nextSibling,optgroup=null);else{if(nodeName==="OPTION"){if(curChild.hasAttribute("selected")){selectedIndex=i;break}i++}curChild=curChild.nextSibling,!curChild&&optgroup&&(curChild=optgroup.nextSibling,optgroup=null)}fromEl.selectedIndex=selectedIndex}}},ELEMENT_NODE=1,DOCUMENT_FRAGMENT_NODE$1=11,TEXT_NODE=3,COMMENT_NODE=8;function noop(){}function defaultGetNodeKey(node){if(node)return node.getAttribute&&node.getAttribute("id")||node.id}function morphdomFactory(morphAttrs2){return function(fromNode,toNode,options){if(options||(options={}),typeof toNode=="string")if(fromNode.nodeName==="#document"||fromNode.nodeName==="HTML"){var toNodeHtml=toNode;toNode=doc.createElement("html"),toNode.innerHTML=toNodeHtml}else if(fromNode.nodeName==="BODY"){var toNodeBody=toNode;toNode=doc.createElement("html"),toNode.innerHTML=toNodeBody;var bodyElement=toNode.querySelector("body");bodyElement&&(toNode=bodyElement)}else toNode=toElement(toNode);else toNode.nodeType===DOCUMENT_FRAGMENT_NODE$1&&(toNode=toNode.firstElementChild);var getNodeKey=options.getNodeKey||defaultGetNodeKey,onBeforeNodeAdded=options.onBeforeNodeAdded||noop,onNodeAdded=options.onNodeAdded||noop,onBeforeElUpdated=options.onBeforeElUpdated||noop,onElUpdated=options.onElUpdated||noop,onBeforeNodeDiscarded=options.onBeforeNodeDiscarded||noop,onNodeDiscarded=options.onNodeDiscarded||noop,onBeforeElChildrenUpdated=options.onBeforeElChildrenUpdated||noop,skipFromChildren=options.skipFromChildren||noop,addChild=options.addChild||function(parent,child){return parent.appendChild(child)},childrenOnly=options.childrenOnly===!0,fromNodesLookup=Object.create(null),keyedRemovalList=[];function addKeyedRemoval(key){keyedRemovalList.push(key)}function walkDiscardedChildNodes(node,skipKeyedNodes){if(node.nodeType===ELEMENT_NODE)for(var curChild=node.firstChild;curChild;){var key=void 0;skipKeyedNodes&&(key=getNodeKey(curChild))?addKeyedRemoval(key):(onNodeDiscarded(curChild),curChild.firstChild&&walkDiscardedChildNodes(curChild,skipKeyedNodes)),curChild=curChild.nextSibling}}function removeNode(node,parentNode,skipKeyedNodes){onBeforeNodeDiscarded(node)!==!1&&(parentNode&&parentNode.removeChild(node),onNodeDiscarded(node),walkDiscardedChildNodes(node,skipKeyedNodes))}function indexTree(node){if(node.nodeType===ELEMENT_NODE||node.nodeType===DOCUMENT_FRAGMENT_NODE$1)for(var curChild=node.firstChild;curChild;){var key=getNodeKey(curChild);key&&(fromNodesLookup[key]=curChild),indexTree(curChild),curChild=curChild.nextSibling}}indexTree(fromNode);function handleNodeAdded(el){onNodeAdded(el);for(var curChild=el.firstChild;curChild;){var nextSibling=curChild.nextSibling,key=getNodeKey(curChild);if(key){var unmatchedFromEl=fromNodesLookup[key];unmatchedFromEl&&compareNodeNames(curChild,unmatchedFromEl)?(curChild.parentNode.replaceChild(unmatchedFromEl,curChild),morphEl(unmatchedFromEl,curChild)):handleNodeAdded(curChild)}else handleNodeAdded(curChild);curChild=nextSibling}}function cleanupFromEl(fromEl,curFromNodeChild,curFromNodeKey){for(;curFromNodeChild;){var fromNextSibling=curFromNodeChild.nextSibling;(curFromNodeKey=getNodeKey(curFromNodeChild))?addKeyedRemoval(curFromNodeKey):removeNode(curFromNodeChild,fromEl,!0),curFromNodeChild=fromNextSibling}}function morphEl(fromEl,toEl,childrenOnly2){var toElKey=getNodeKey(toEl);if(toElKey&&delete fromNodesLookup[toElKey],!childrenOnly2){var beforeUpdateResult=onBeforeElUpdated(fromEl,toEl);if(beforeUpdateResult===!1||(beforeUpdateResult instanceof HTMLElement&&(fromEl=beforeUpdateResult,indexTree(fromEl)),morphAttrs2(fromEl,toEl),onElUpdated(fromEl),onBeforeElChildrenUpdated(fromEl,toEl)===!1))return}fromEl.nodeName!=="TEXTAREA"?morphChildren(fromEl,toEl):specialElHandlers.TEXTAREA(fromEl,toEl)}function morphChildren(fromEl,toEl){var skipFrom=skipFromChildren(fromEl,toEl),curToNodeChild=toEl.firstChild,curFromNodeChild=fromEl.firstChild,curToNodeKey,curFromNodeKey,fromNextSibling,toNextSibling,matchingFromEl;outer:for(;curToNodeChild;){for(toNextSibling=curToNodeChild.nextSibling,curToNodeKey=getNodeKey(curToNodeChild);!skipFrom&&curFromNodeChild;){if(fromNextSibling=curFromNodeChild.nextSibling,curToNodeChild.isSameNode&&curToNodeChild.isSameNode(curFromNodeChild)){curToNodeChild=toNextSibling,curFromNodeChild=fromNextSibling;continue outer}curFromNodeKey=getNodeKey(curFromNodeChild);var curFromNodeType=curFromNodeChild.nodeType,isCompatible=void 0;if(curFromNodeType===curToNodeChild.nodeType&&(curFromNodeType===ELEMENT_NODE?(curToNodeKey?curToNodeKey!==curFromNodeKey&&((matchingFromEl=fromNodesLookup[curToNodeKey])?fromNextSibling===matchingFromEl?isCompatible=!1:(fromEl.insertBefore(matchingFromEl,curFromNodeChild),curFromNodeKey?addKeyedRemoval(curFromNodeKey):removeNode(curFromNodeChild,fromEl,!0),curFromNodeChild=matchingFromEl,curFromNodeKey=getNodeKey(curFromNodeChild)):isCompatible=!1):curFromNodeKey&&(isCompatible=!1),isCompatible=isCompatible!==!1&&compareNodeNames(curFromNodeChild,curToNodeChild),isCompatible&&morphEl(curFromNodeChild,curToNodeChild)):(curFromNodeType===TEXT_NODE||curFromNodeType==COMMENT_NODE)&&(isCompatible=!0,curFromNodeChild.nodeValue!==curToNodeChild.nodeValue&&(curFromNodeChild.nodeValue=curToNodeChild.nodeValue))),isCompatible){curToNodeChild=toNextSibling,curFromNodeChild=fromNextSibling;continue outer}curFromNodeKey?addKeyedRemoval(curFromNodeKey):removeNode(curFromNodeChild,fromEl,!0),curFromNodeChild=fromNextSibling}if(curToNodeKey&&(matchingFromEl=fromNodesLookup[curToNodeKey])&&compareNodeNames(matchingFromEl,curToNodeChild))skipFrom||addChild(fromEl,matchingFromEl),morphEl(matchingFromEl,curToNodeChild);else{var onBeforeNodeAddedResult=onBeforeNodeAdded(curToNodeChild);onBeforeNodeAddedResult!==!1&&(onBeforeNodeAddedResult&&(curToNodeChild=onBeforeNodeAddedResult),curToNodeChild.actualize&&(curToNodeChild=curToNodeChild.actualize(fromEl.ownerDocument||doc)),addChild(fromEl,curToNodeChild),handleNodeAdded(curToNodeChild))}curToNodeChild=toNextSibling,curFromNodeChild=fromNextSibling}cleanupFromEl(fromEl,curFromNodeChild,curFromNodeKey);var specialElHandler=specialElHandlers[fromEl.nodeName];specialElHandler&&specialElHandler(fromEl,toEl)}var morphedNode=fromNode,morphedNodeType=morphedNode.nodeType,toNodeType=toNode.nodeType;if(!childrenOnly){if(morphedNodeType===ELEMENT_NODE)toNodeType===ELEMENT_NODE?compareNodeNames(fromNode,toNode)||(onNodeDiscarded(fromNode),morphedNode=moveChildren(fromNode,createElementNS(toNode.nodeName,toNode.namespaceURI))):morphedNode=toNode;else if(morphedNodeType===TEXT_NODE||morphedNodeType===COMMENT_NODE){if(toNodeType===morphedNodeType)return morphedNode.nodeValue!==toNode.nodeValue&&(morphedNode.nodeValue=toNode.nodeValue),morphedNode;morphedNode=toNode}}if(morphedNode===toNode)onNodeDiscarded(fromNode);else{if(toNode.isSameNode&&toNode.isSameNode(morphedNode))return;if(morphEl(morphedNode,toNode,childrenOnly),keyedRemovalList)for(var i=0,len=keyedRemovalList.length;i<len;i++){var elToRemove=fromNodesLookup[keyedRemovalList[i]];elToRemove&&removeNode(elToRemove,elToRemove.parentNode,!1)}}return!childrenOnly&&morphedNode!==fromNode&&fromNode.parentNode&&(morphedNode.actualize&&(morphedNode=morphedNode.actualize(fromNode.ownerDocument||doc)),fromNode.parentNode.replaceChild(morphedNode,fromNode)),morphedNode}}var morphdom2=morphdomFactory(morphAttrs);module.exports=morphdom2}});var import_morphdom=__toESM(require_morphdom());window.__widgetMorphdom=import_morphdom.default;})();';

// src/client/widget-html.ts
var MIN_WIDGET_HEIGHT = 20;
var MAX_WIDGET_HEIGHT = 2400;
var WIDGET_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline'; img-src data: blob: https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; font-src https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; connect-src https://cdnjs.cloudflare.com https://esm.sh https://cdn.jsdelivr.net https://unpkg.com";
var HOST_MINIMAL_CSS = `
html, body {
  background: transparent;
  margin: 0;
  padding: 0;
  color: var(--color-text-primary);
  font-family: var(--font-sans);
  font-size: 13px;
  line-height: 1.6;
}
*, *::before, *::after {
  box-sizing: border-box;
}
#root {
  width: 100%;
  overflow-x: auto;
  overflow-y: hidden;
}
h1 {
  font-size: 15px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 8px;
  color: var(--color-text-primary);
}
h2 {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 6px;
  color: var(--color-text-primary);
}
h3 {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  margin: 0 0 4px;
  color: var(--color-text-primary);
}
button, input, select, textarea {
  font-family: inherit;
  font-size: 13px;
  line-height: 1.4;
  color: var(--color-text-primary);
  background: var(--color-background-secondary);
  border: 0.5px solid var(--border);
  border-radius: var(--border-radius-md);
  padding: 5px 10px;
}
button {
  cursor: pointer;
  background: transparent;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
button:hover:not(:disabled) {
  background: var(--color-background-secondary);
  border-color: var(--color-border-secondary);
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible {
  outline: 1.5px solid var(--color-text-info);
  outline-offset: 1px;
}
`;
function escapeHtmlAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeStyleContent(cssText) {
  return cssText.replace(/<\/style/gi, "<\\/style");
}
function serializeJsonForScript(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}
function buildWidgetSrcdoc(options) {
  const bootstrapScript = `(function () {
  var FRAME_ID = ${serializeJsonForScript(options.frameId)};
  var INITIAL_THEME = ${serializeJsonForScript(options.initialTheme)};
  var MIN_H = ${MIN_WIDGET_HEIGHT};
  var MAX_H = ${MAX_WIDGET_HEIGHT};
  var RESIZE_THROTTLE_MS = 60;
  var GROWTH_DEBOUNCE_MS = 110;

  window.__widgetInjectedThemeVars = window.__widgetInjectedThemeVars || [];
  window.__widgetTheme = { isDark: Boolean(INITIAL_THEME && INITIAL_THEME.isDark), vars: (INITIAL_THEME && INITIAL_THEME.vars) || {} };

  var originalMatchMedia = typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
  var schemeMediaQueries = new Set();

  function matchesColorSchemeQuery(query, isDark) {
    var q = String(query || '').toLowerCase();
    if (q.indexOf('prefers-color-scheme: light') !== -1 || q.indexOf('prefers-color-scheme:light') !== -1) {
      return !isDark;
    }
    return Boolean(isDark);
  }

  window.matchMedia = function (query) {
    var q = String(query || '');
    if (q.toLowerCase().indexOf('prefers-color-scheme') === -1) {
      return originalMatchMedia ? originalMatchMedia(q) : {
        matches: false,
        media: q,
        onchange: null,
        addListener: function () {},
        removeListener: function () {},
        addEventListener: function () {},
        removeEventListener: function () {},
        dispatchEvent: function () { return false; }
      };
    }

    var listeners = new Set();
    var onchangeFn = null;
    var mql = {
      media: q,
      get matches() {
        return matchesColorSchemeQuery(q, Boolean(window.__widgetTheme && window.__widgetTheme.isDark));
      },
      get onchange() {
        return onchangeFn;
      },
      set onchange(fn) {
        onchangeFn = typeof fn === 'function' ? fn : null;
      },
      addEventListener: function (type, fn) {
        if (type === 'change' && fn) listeners.add(fn);
      },
      removeEventListener: function (type, fn) {
        if (type === 'change') listeners.delete(fn);
      },
      addListener: function (fn) {
        if (fn) listeners.add(fn);
      },
      removeListener: function (fn) {
        listeners.delete(fn);
      },
      dispatchEvent: function (ev) {
        if (typeof onchangeFn === 'function') {
          try { onchangeFn.call(mql, ev); } catch (e) {}
        }
        listeners.forEach(function (listener) {
          try {
            if (typeof listener === 'function') listener.call(mql, ev);
            else if (listener && typeof listener.handleEvent === 'function') listener.handleEvent(ev);
          } catch (e) {}
        });
        return true;
      }
    };
    schemeMediaQueries.add(mql);
    return mql;
  };

  function notifyColorSchemeQueries() {
    schemeMediaQueries.forEach(function (mql) {
      var eventObj;
      try {
        eventObj = typeof MediaQueryListEvent === 'function'
          ? new MediaQueryListEvent('change', { matches: mql.matches, media: mql.media })
          : { type: 'change', matches: mql.matches, media: mql.media, target: mql, currentTarget: mql };
      } catch (e) {
        eventObj = { type: 'change', matches: mql.matches, media: mql.media, target: mql, currentTarget: mql };
      }
      mql.dispatchEvent(eventObj);
    });
  }

  function applyWidgetTheme(data) {
    var nextDark = Boolean(data && data.isDark);
    var prevDark = Boolean(window.__widgetTheme && window.__widgetTheme.isDark);
    var vars = (data && data.vars && typeof data.vars === 'object') ? data.vars : {};
    var rootEl = document.documentElement;
    var rootStyle = rootEl.style;

    var prevKeys = Array.isArray(window.__widgetInjectedThemeVars) ? window.__widgetInjectedThemeVars : [];
    for (var i = 0; i < prevKeys.length; i++) {
      rootStyle.removeProperty(prevKeys[i]);
    }

    var nextKeys = [];
    var keys = Object.keys(vars);
    for (var j = 0; j < keys.length; j++) {
      var key = keys[j];
      var val = vars[key];
      if (typeof val === 'string' && val.length > 0) {
        rootStyle.setProperty(key, val);
        nextKeys.push(key);
      }
    }
    window.__widgetInjectedThemeVars = nextKeys;

    rootEl.setAttribute('data-widget-theme', nextDark ? 'dark' : 'light');
    rootStyle.colorScheme = nextDark ? 'dark' : 'light';
    rootEl.classList.toggle('dark', nextDark);
    if (document.body) {
      document.body.classList.toggle('dark', nextDark);
    }

    window.__widgetTheme = { isDark: nextDark, vars: vars };
    if (prevDark !== nextDark) {
      notifyColorSchemeQueries();
    }
    try {
      window.dispatchEvent(new CustomEvent('widget:themechange', { detail: window.__widgetTheme }));
    } catch (e) {}
  }

  applyWidgetTheme(INITIAL_THEME);

  window.sendPrompt = function (prompt) {
    if (typeof prompt !== 'string') return;
    var trimmed = prompt.trim();
    if (!trimmed) return;
    window.parent.postMessage({ type: 'widget:sendPrompt', frameId: FRAME_ID, prompt: trimmed }, '*');
  };

  var rootNode = document.getElementById('root');
  var blobUrls = new Map();
  var activeRenderGen = 0;

  function revokeAllBlobUrls() {
    blobUrls.forEach(function (url) {
      try { URL.revokeObjectURL(url); } catch (e) {}
    });
    blobUrls.clear();
  }

  function applyAssetToDom(rawPath, objectUrl) {
    if (!rootNode) return;
    var imgs = rootNode.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.getAttribute('data-widget-raw-src') === rawPath || img.getAttribute('src') === rawPath) {
        img.setAttribute('data-widget-raw-src', rawPath);
        img.addEventListener('load', function () { scheduleResize(true); }, { once: true });
        img.setAttribute('src', objectUrl);
      }
    }
    var svgImages = rootNode.querySelectorAll('image');
    for (var j = 0; j < svgImages.length; j++) {
      var svgImg = svgImages[j];
      var matchRaw = svgImg.getAttribute('data-widget-raw-href') === rawPath
        || svgImg.getAttribute('href') === rawPath
        || svgImg.getAttribute('xlink:href') === rawPath;
      if (matchRaw) {
        svgImg.setAttribute('data-widget-raw-href', rawPath);
        svgImg.setAttribute('href', objectUrl);
        if (svgImg.hasAttribute('xlink:href')) {
          svgImg.setAttribute('xlink:href', objectUrl);
        }
      }
    }
  }

  var lastSentHeight = 0;
  var lastResizeSentAt = 0;
  var resizeTimer = 0;

  function computeWidgetHeight() {
    if (!rootNode) return MIN_H;
    var rectH = rootNode.getBoundingClientRect().height;
    var ceilH = Math.ceil(rectH);
    if (!Number.isFinite(ceilH) || ceilH < MIN_H) return MIN_H;
    if (ceilH > MAX_H) return MAX_H;
    return ceilH;
  }

  function flushResize() {
    resizeTimer = 0;
    var nextHeight = computeWidgetHeight();
    if (nextHeight === lastSentHeight) return;
    lastSentHeight = nextHeight;
    lastResizeSentAt = Date.now();
    window.parent.postMessage({ type: 'widget:resize', frameId: FRAME_ID, height: nextHeight }, '*');
  }

  function scheduleResize(immediate) {
    var nextHeight = computeWidgetHeight();
    if (nextHeight === lastSentHeight && resizeTimer === 0) return;

    if (resizeTimer !== 0) {
      clearTimeout(resizeTimer);
      resizeTimer = 0;
    }

    var now = Date.now();
    var elapsed = now - lastResizeSentAt;
    if (immediate && elapsed >= RESIZE_THROTTLE_MS) {
      flushResize();
      return;
    }

    var delay = RESIZE_THROTTLE_MS;
    if (nextHeight > lastSentHeight && elapsed < GROWTH_DEBOUNCE_MS) {
      delay = GROWTH_DEBOUNCE_MS;
    } else if (elapsed < RESIZE_THROTTLE_MS) {
      delay = RESIZE_THROTTLE_MS - elapsed;
    }
    resizeTimer = setTimeout(flushResize, delay);
  }

  if (rootNode && typeof ResizeObserver === 'function') {
    var ro = new ResizeObserver(function () {
      scheduleResize(false);
    });
    ro.observe(rootNode);
  }

  function loadExternalScript(desc) {
    return new Promise(function (resolve) {
      var el = document.createElement('script');
      el.async = false;
      var attrs = desc.attrs || {};
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        var val = attrs[key];
        if (val === '') {
          el.setAttribute(key, '');
        } else {
          el.setAttribute(key, val);
        }
      }
      el.onload = function () { resolve(); };
      el.onerror = function (err) {
        console.error('[dsh-plugin-visualizer] Failed to load external script:', desc.src, err);
        resolve();
      };
      el.src = desc.src;
      (document.body || document.documentElement).appendChild(el);
    });
  }

  function runInlineScript(desc) {
    return new Promise(function (resolve) {
      var el = document.createElement('script');
      if (desc.isModule) {
        // Per HTML spec a dynamically inserted inline <script type="module"> (no src)
        // never fires a load event, which would hang the execution chain forever.
        // Materialize the module as a Blob URL module script so load fires normally.
        var blobUrl = URL.createObjectURL(new Blob([desc.code], { type: 'text/javascript' }));
        var settled = false;
        var finish = function () {
          if (settled) return;
          settled = true;
          try { URL.revokeObjectURL(blobUrl); } catch (e) {}
          resolve();
        };
        el.type = 'module';
        el.src = blobUrl;
        el.onload = function () { finish(); };
        el.onerror = function (err) {
          console.error('[dsh-plugin-visualizer] Failed module script:', err);
          finish();
        };
        (document.body || document.documentElement).appendChild(el);
        return;
      }
      el.textContent = desc.code;
      (document.body || document.documentElement).appendChild(el);
      resolve();
    });
  }

  async function executeWidgetScripts(externalScripts, inlineScripts, generation) {
    for (var i = 0; i < externalScripts.length; i++) {
      if (generation !== activeRenderGen) return;
      await loadExternalScript(externalScripts[i]);
    }
    for (var j = 0; j < inlineScripts.length; j++) {
      if (generation !== activeRenderGen) return;
      await runInlineScript(inlineScripts[j]);
    }
    if (generation === activeRenderGen) {
      scheduleResize(true);
    }
  }

  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return;
    var msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    if (msg.type === 'widget:theme') {
      if (msg.frameId && msg.frameId !== FRAME_ID) return;
      applyWidgetTheme(msg);
      scheduleResize(false);
      return;
    }

    if (msg.frameId !== FRAME_ID) return;

    if (msg.type === 'widget:ping') {
      window.parent.postMessage({ type: 'widget:ready', frameId: FRAME_ID }, '*');
      return;
    }

    if (msg.type === 'widget:render') {
      if (!rootNode) return;
      if (msg.mode === 'stream') {
        var nextContainer = document.createElement('div');
        nextContainer.id = 'root';
        nextContainer.innerHTML = typeof msg.markup === 'string' ? msg.markup : '';
        if (typeof window.__widgetMorphdom === 'function') {
          window.__widgetMorphdom(rootNode, nextContainer);
        } else {
          rootNode.innerHTML = nextContainer.innerHTML;
        }
        scheduleResize(false);
        return;
      }

      if (msg.mode === 'final') {
        activeRenderGen += 1;
        var currentGen = activeRenderGen;
        revokeAllBlobUrls();
        rootNode.innerHTML = typeof msg.markup === 'string' ? msg.markup : '';
        scheduleResize(true);
        var ext = Array.isArray(msg.externalScripts) ? msg.externalScripts : [];
        var inl = Array.isArray(msg.inlineScripts) ? msg.inlineScripts : [];
        if (ext.length > 0 || inl.length > 0) {
          void executeWidgetScripts(ext, inl, currentGen);
        }
      }
      return;
    }

    if (msg.type === 'widget:asset-blob') {
      if (typeof msg.rawPath !== 'string') return;
      var blob = msg.blob instanceof Blob
        ? msg.blob
        : new Blob([msg.buffer], { type: msg.mimeType || 'application/octet-stream' });
      var prevUrl = blobUrls.get(msg.rawPath);
      if (prevUrl) {
        try { URL.revokeObjectURL(prevUrl); } catch (e) {}
      }
      var nextUrl = URL.createObjectURL(blob);
      blobUrls.set(msg.rawPath, nextUrl);
      applyAssetToDom(msg.rawPath, nextUrl);
      scheduleResize(false);
      return;
    }

    if (msg.type === 'widget:revoke-assets') {
      revokeAllBlobUrls();
    }
  });

  window.addEventListener('pagehide', revokeAllBlobUrls);
  window.addEventListener('beforeunload', revokeAllBlobUrls);

  window.parent.postMessage({ type: 'widget:ready', frameId: FRAME_ID }, '*');
})();`;
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="${escapeHtmlAttr(WIDGET_CSP)}" />
<style>${escapeStyleContent(theme_static_root_default)}</style>
<style>${escapeStyleContent(root_typography_default)}</style>
<style>${escapeStyleContent(root_vars_default)}</style>
<style>${escapeStyleContent(widget_base_default)}</style>
<style>${escapeStyleContent(HOST_MINIMAL_CSS)}</style>
<script>${virtual_morphdom_default}<\/script>
</head>
<body>
<div id="root"></div>
<script>${bootstrapScript}<\/script>
</body>
</html>`;
}

// src/client/widget-images.ts
var NON_LOCAL_URL_RE = /^(?:https?:|data:|blob:|about:|javascript:|mailto:|\/\/|#)/i;
var WINDOWS_DRIVE_ABS_RE = /^[A-Za-z]:[\\/]/;
var WINDOWS_UNC_ABS_RE = /^\\\\[^\\]/;
var TAG_IMAGE_REF_RE = /(?:<(img)\b([^>]*)>|<(image)\b([^>]*)>)/gi;
var ATTR_RE = /([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
function stripNonDomBlocks(markup) {
  return markup.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "");
}
function isLocalAssetRef(rawRef) {
  const trimmed = rawRef.trim();
  if (!trimmed) return false;
  if (/^file:\/\//i.test(trimmed)) return true;
  return !NON_LOCAL_URL_RE.test(trimmed);
}
function scanLocalImageRefs(markup) {
  if (!markup) return [];
  const cleaned = stripNonDomBlocks(markup);
  const seen = /* @__PURE__ */ new Set();
  const refs = [];
  TAG_IMAGE_REF_RE.lastIndex = 0;
  let tagMatch;
  while ((tagMatch = TAG_IMAGE_REF_RE.exec(cleaned)) !== null) {
    const tagName = (tagMatch[1] ?? tagMatch[3] ?? "").toLowerCase();
    const rawAttrs = tagMatch[2] ?? tagMatch[4] ?? "";
    if (!rawAttrs) continue;
    let primaryRef;
    let xlinkRef;
    ATTR_RE.lastIndex = 0;
    let attrMatch;
    while ((attrMatch = ATTR_RE.exec(rawAttrs)) !== null) {
      const attrName = (attrMatch[1] ?? "").toLowerCase();
      const attrVal = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
      if (tagName === "img" && attrName === "src") {
        primaryRef = attrVal;
      } else if (tagName === "image" && attrName === "href") {
        primaryRef = attrVal;
      } else if (tagName === "image" && attrName === "xlink:href") {
        xlinkRef = attrVal;
      }
    }
    const candidate = primaryRef ?? xlinkRef;
    if (!candidate) continue;
    const trimmed = candidate.trim();
    if (!isLocalAssetRef(trimmed)) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      refs.push(trimmed);
    }
  }
  return refs;
}
function parseFileUrlToPath(fileUrl) {
  try {
    const parsed = new URL(fileUrl);
    if (parsed.protocol !== "file:") return null;
    let pathname = decodeURIComponent(parsed.pathname);
    if (parsed.host && parsed.host !== "localhost") {
      return `\\\\${parsed.host}${pathname.replace(/\//g, "\\")}`;
    }
    if (/^\/[A-Za-z]:\//.test(pathname)) {
      pathname = pathname.slice(1);
    }
    return pathname;
  } catch {
    return null;
  }
}
function normalizePosixSegments(rawPath) {
  const parts = rawPath.split("/");
  const stack = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0) stack.pop();
      continue;
    }
    stack.push(part);
  }
  return "/" + stack.join("/");
}
function normalizeWindowsSegments(rawPath) {
  const normalizedSlashes = rawPath.replace(/\//g, "\\");
  const uncMatch = /^(\\\\[^\\]+\\[^\\]+)(.*)$/.exec(normalizedSlashes);
  if (uncMatch) {
    const prefix = uncMatch[1];
    const rest2 = (uncMatch[2] ?? "").split("\\");
    const stack2 = [];
    for (const part of rest2) {
      if (!part || part === ".") continue;
      if (part === "..") {
        if (stack2.length > 0) stack2.pop();
        continue;
      }
      stack2.push(part);
    }
    return stack2.length > 0 ? `${prefix}\\${stack2.join("\\")}` : prefix;
  }
  const driveMatch = /^([A-Za-z]:)(.*)$/.exec(normalizedSlashes);
  if (!driveMatch) return normalizedSlashes;
  const drive = driveMatch[1];
  const rest = (driveMatch[2] ?? "").split("\\");
  const stack = [];
  for (const part of rest) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (stack.length > 0) stack.pop();
      continue;
    }
    stack.push(part);
  }
  return `${drive}\\${stack.join("\\")}`;
}
function isWindowsPath(pathStr) {
  return WINDOWS_DRIVE_ABS_RE.test(pathStr) || WINDOWS_UNC_ABS_RE.test(pathStr);
}
function isAbsolutePath(pathStr) {
  return isWindowsPath(pathStr) || pathStr.startsWith("/");
}
function joinAndNormalizeBasePath(baseDir, relativePath) {
  if (isWindowsPath(baseDir)) {
    const trimmedBase2 = baseDir.replace(/[\\/]+$/, "");
    const trimmedRel2 = relativePath.replace(/^[\\/]+/, "");
    return normalizeWindowsSegments(`${trimmedBase2}\\${trimmedRel2}`);
  }
  const trimmedBase = baseDir.replace(/\/+$/, "") || "/";
  const trimmedRel = relativePath.replace(/^\/+/, "");
  return normalizePosixSegments(`${trimmedBase}/${trimmedRel}`);
}
function resolveLocalAssetPath(rawRef, cwd, home) {
  if (rawRef.includes("\0")) return null;
  const resolved = resolveLocalAssetPathUnsafe(rawRef, cwd, home);
  if (!resolved || resolved.includes("\0")) return null;
  return resolved;
}
function resolveLocalAssetPathUnsafe(rawRef, cwd, home) {
  let candidate = rawRef.trim();
  if (!isLocalAssetRef(candidate)) return null;
  if (/^file:\/\//i.test(candidate)) {
    const parsed = parseFileUrlToPath(candidate);
    if (!parsed) return null;
    candidate = parsed;
  }
  candidate = candidate.replace(/[?#].*$/, "");
  if (!candidate) return null;
  if (candidate === "~" || candidate.startsWith("~/") || candidate.startsWith("~\\")) {
    if (!home) return null;
    const rest = candidate.slice(2);
    return rest ? joinAndNormalizeBasePath(home, rest) : home;
  }
  if (isAbsolutePath(candidate)) {
    return isWindowsPath(candidate) ? normalizeWindowsSegments(candidate) : normalizePosixSegments(candidate);
  }
  if (!cwd) return null;
  return joinAndNormalizeBasePath(cwd, candidate);
}
var ALLOWED_IMAGE_MIME_TYPES = /* @__PURE__ */ new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/svg+xml"
]);
function normalizeMimeType(mimeType) {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}
function isAllowedImageMimeType(mimeType) {
  return ALLOWED_IMAGE_MIME_TYPES.has(normalizeMimeType(mimeType));
}
async function fetchLocalWorkspaceImages(markup, options) {
  const refs = scanLocalImageRefs(markup);
  if (refs.length === 0) return;
  const baseUri = typeof document !== "undefined" ? document.baseURI : "http://localhost/";
  await Promise.all(
    refs.map(async (rawPath) => {
      const absPath = resolveLocalAssetPath(rawPath, options.cwd, options.home);
      if (!absPath) return;
      const apiUrl = new URL(`api/file?path=${encodeURIComponent(absPath)}`, baseUri).toString();
      try {
        const res = await fetch(apiUrl, { signal: options.signal });
        if (!res.ok || options.signal.aborted) return;
        const headerMime = res.headers.get("content-type");
        if (headerMime && !isAllowedImageMimeType(headerMime)) return;
        const blob = await res.blob();
        if (options.signal.aborted) return;
        const mimeType = normalizeMimeType(headerMime || blob.type || "");
        if (!isAllowedImageMimeType(mimeType)) return;
        const buffer = await blob.arrayBuffer();
        if (options.signal.aborted) return;
        options.onAssetLoaded({ rawPath, absPath, buffer, mimeType });
      } catch {
      }
    })
  );
}

// src/client/widget-stream.ts
var STREAM_OPEN_FENCE_RE = /^\s*```(?:html|htm|svg|xml)?[ \t]*\r?\n?/i;
var STREAM_CLOSE_FENCE_RE = /\r?\n?```\s*$/;
var OUTER_WRAPPER_TAGS_RE = /<!DOCTYPE\b[^>]*>|<\/?(?:html|head|body)\b[^>]*>/gi;
var DOCUMENT_META_TAGS_RE = /<meta\b[^>]*>|<title\b[^>]*>[\s\S]*?<\/title\s*>/gi;
var COMPLETE_SCRIPT_RE = /<script\b[^>]*>[\s\S]*?<\/script\s*>/gi;
var TRAILING_UNCLOSED_SCRIPT_RE = /<script\b[\s\S]*$/i;
var TRAILING_UNCLOSED_STYLE_RE = /<style\b(?![\s\S]*<\/style\s*>)[\s\S]*$/i;
var TRAILING_UNCLOSED_COMMENT_RE = /<!--(?![\s\S]*-->)[\s\S]*$/;
var TRAILING_INCOMPLETE_TAG_RE = /<[^>]*$/;
var SCRIPT_ATTR_RE = /([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
var EXECUTABLE_JS_TYPES = /* @__PURE__ */ new Set([
  "",
  "text/javascript",
  "application/javascript",
  "text/ecmascript",
  "application/ecmascript",
  "module"
]);
function stripDocumentWrappers(raw, isSettled) {
  let text = raw.replace(STREAM_OPEN_FENCE_RE, "");
  if (isSettled) {
    text = text.replace(STREAM_CLOSE_FENCE_RE, "");
  } else if (/\r?\n```\s*$/.test(text)) {
    text = text.replace(STREAM_CLOSE_FENCE_RE, "");
  }
  text = text.replace(OUTER_WRAPPER_TAGS_RE, "");
  text = text.replace(DOCUMENT_META_TAGS_RE, "");
  return text;
}
function sanitizeStreamingMarkup(rawWidgetCode) {
  if (!rawWidgetCode) return "";
  let clean = stripDocumentWrappers(rawWidgetCode, false);
  clean = clean.replace(COMPLETE_SCRIPT_RE, "");
  clean = clean.replace(TRAILING_UNCLOSED_SCRIPT_RE, "");
  clean = clean.replace(TRAILING_UNCLOSED_STYLE_RE, "");
  clean = clean.replace(TRAILING_UNCLOSED_COMMENT_RE, "");
  clean = clean.replace(TRAILING_INCOMPLETE_TAG_RE, "");
  return clean;
}
function parseAttributes(rawAttrs) {
  const attrs = {};
  SCRIPT_ATTR_RE.lastIndex = 0;
  let match;
  while ((match = SCRIPT_ATTR_RE.exec(rawAttrs)) !== null) {
    const key = match[1]?.toLowerCase();
    if (!key) continue;
    const val = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = val;
  }
  return attrs;
}
function parseSettledWidget(rawWidgetCode) {
  const unwrapped = stripDocumentWrappers(rawWidgetCode, true);
  const externalScripts = [];
  const inlineScripts = [];
  const scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  const markupParts = [];
  let lastIndex = 0;
  let match;
  while ((match = scriptRe.exec(unwrapped)) !== null) {
    markupParts.push(unwrapped.slice(lastIndex, match.index));
    lastIndex = match.index + match[0].length;
    const rawAttrs = match[1] ?? "";
    const innerCode = match[2] ?? "";
    const attrs = parseAttributes(rawAttrs);
    const normalizedType = (attrs.type ?? "").trim().toLowerCase().split(";")[0]?.trim() ?? "";
    if (!EXECUTABLE_JS_TYPES.has(normalizedType)) {
      markupParts.push(match[0]);
      continue;
    }
    const src = attrs.src?.trim();
    if (src) {
      const forwardedAttrs = {};
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "src" || k === "async" || k === "defer") continue;
        forwardedAttrs[k] = v;
      }
      externalScripts.push({
        kind: "external",
        src,
        attrs: forwardedAttrs
      });
    } else if (innerCode.trim().length > 0) {
      inlineScripts.push({
        kind: "inline",
        code: innerCode,
        isModule: normalizedType === "module"
      });
    }
  }
  markupParts.push(unwrapped.slice(lastIndex));
  return {
    markup: markupParts.join("").trim(),
    externalScripts,
    inlineScripts
  };
}

// src/client/widget-theme.ts
var DARK_ATTRIBUTE = "data-ds-dark-theme";
var LIGHT_FALLBACK = {
  "--color-background-primary": "#ffffff",
  "--color-background-secondary": "rgb(245, 246, 247)",
  "--color-background-tertiary": "rgb(233, 236, 242)",
  "--color-text-primary": "rgb(26, 28, 30)",
  "--color-text-secondary": "rgb(75, 85, 99)",
  "--color-text-tertiary": "rgb(107, 114, 128)",
  "--color-border-primary": "rgba(0, 0, 0, 0.16)",
  "--color-border-secondary": "rgba(0, 0, 0, 0.12)",
  "--color-border-tertiary": "rgba(0, 0, 0, 0.1)"
};
var DARK_FALLBACK = {
  "--color-background-primary": "rgb(21, 21, 23)",
  "--color-background-secondary": "rgb(35, 35, 36)",
  "--color-background-tertiary": "rgb(44, 44, 46)",
  "--color-text-primary": "rgb(245, 246, 248)",
  "--color-text-secondary": "rgb(165, 169, 176)",
  "--color-text-tertiary": "rgb(122, 128, 138)",
  "--color-border-primary": "rgba(255, 255, 255, 0.2)",
  "--color-border-secondary": "rgba(255, 255, 255, 0.16)",
  "--color-border-tertiary": "rgba(255, 255, 255, 0.12)"
};
function normalizeColorToken(value) {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}
function pickDistinctColor(candidates, excluded, fallback) {
  const excludedSet = new Set(excluded.map(normalizeColorToken));
  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    if (!excludedSet.has(normalizeColorToken(trimmed))) {
      return trimmed;
    }
  }
  return fallback;
}
function resolveWidgetThemeVars(isDark, readToken) {
  const fallback = isDark ? DARK_FALLBACK : LIGHT_FALLBACK;
  const read = (name2) => readToken(name2).trim();
  const bgBase = read("--dsw-alias-bg-base");
  const bgLayer1 = read("--dsw-alias-bg-layer-1");
  const bgLayer2 = read("--dsw-alias-bg-layer-2");
  const bgLayer3 = read("--dsw-alias-bg-layer-3");
  const bgModule = read("--dsw-alias-bg-module-platform");
  const bgCard = read("--dsw-alias-card-fill");
  const bgOverlay = read("--dsw-alias-bg-overlay");
  const bgPrimary = bgBase || fallback["--color-background-primary"];
  const bgSecondary = isDark ? pickDistinctColor([bgLayer1, bgLayer2, bgModule], [bgPrimary], fallback["--color-background-secondary"]) : pickDistinctColor([bgLayer2, bgModule, bgCard, bgLayer1], [bgPrimary], fallback["--color-background-secondary"]);
  const bgTertiary = isDark ? pickDistinctColor([bgLayer2, bgLayer3, bgOverlay], [bgPrimary, bgSecondary], fallback["--color-background-tertiary"]) : pickDistinctColor([bgLayer3, bgOverlay, bgModule], [bgPrimary, bgSecondary], fallback["--color-background-tertiary"]);
  const textPrimary = read("--dsw-alias-label-primary") || fallback["--color-text-primary"];
  const textSecondary = read("--dsw-alias-label-secondary") || fallback["--color-text-secondary"];
  const textTertiary = read("--dsw-alias-label-tertiary") || fallback["--color-text-tertiary"];
  const borderL4 = read("--dsw-alias-border-l4");
  const borderL3 = read("--dsw-alias-border-l3");
  const borderL2 = read("--dsw-alias-border-l2");
  const borderL1 = read("--dsw-alias-border-l1");
  return {
    "--color-background-primary": bgPrimary,
    "--color-background-secondary": bgSecondary,
    "--color-background-tertiary": bgTertiary,
    "--color-text-primary": textPrimary,
    "--color-text-secondary": textSecondary,
    "--color-text-tertiary": textTertiary,
    "--color-border-primary": borderL4 || borderL3 || fallback["--color-border-primary"],
    "--color-border-secondary": borderL3 || borderL2 || fallback["--color-border-secondary"],
    "--color-border-tertiary": borderL2 || borderL1 || fallback["--color-border-tertiary"]
  };
}
function readHostWidgetTheme() {
  if (typeof document === "undefined" || !document.body) {
    return { isDark: false, vars: LIGHT_FALLBACK };
  }
  const isDark = document.body.hasAttribute(DARK_ATTRIBUTE);
  const computed = getComputedStyle(document.body);
  return {
    isDark,
    vars: resolveWidgetThemeVars(isDark, (tokenName) => computed.getPropertyValue(tokenName))
  };
}
function themeSnapshotsEqual(a, b) {
  if (a.isDark !== b.isDark) return false;
  for (const key of Object.keys(a.vars)) {
    if (a.vars[key] !== b.vars[key]) return false;
  }
  return true;
}
function subscribeHostWidgetTheme(onChange) {
  if (typeof document === "undefined" || !document.body || typeof MutationObserver === "undefined") {
    return () => {
    };
  }
  let last = readHostWidgetTheme();
  let rafId = 0;
  const checkAndNotify = () => {
    rafId = 0;
    const next = readHostWidgetTheme();
    if (!themeSnapshotsEqual(last, next)) {
      last = next;
      onChange(next);
    }
  };
  const scheduleCheck = () => {
    if (rafId !== 0) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(checkAndNotify);
    } else {
      checkAndNotify();
    }
  };
  const observer = new MutationObserver(scheduleCheck);
  observer.observe(document.body, {
    attributes: true,
    attributeFilter: [DARK_ATTRIBUTE, "style", "class", "data-theme"]
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style", "class", "data-theme"]
    });
  }
  return () => {
    observer.disconnect();
    if (rafId !== 0 && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
}

// src/client/WidgetSandbox.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function WidgetSandbox(props) {
  const {
    widgetId,
    title,
    widgetCode,
    phase = "result",
    cwd,
    home,
    sendPrompt,
    fallbackTitle = "\u5185\u8054\u53EF\u89C6\u5316\u7EC4\u4EF6",
    fallbackError = "\u6E32\u67D3\u53EF\u89C6\u5316\u7EC4\u4EF6\u5931\u8D25",
    errorText
  } = props;
  const resolvedTitle = title.trim() || fallbackTitle;
  const frameId = React2.useMemo(
    () => `dsh-viz-${widgetId}-${Math.random().toString(36).slice(2, 8)}`,
    [widgetId]
  );
  const initialSrcdoc = React2.useMemo(
    () => buildWidgetSrcdoc({
      frameId,
      initialTheme: readHostWidgetTheme()
    }),
    [frameId]
  );
  const [height, setHeight] = React2.useState(MIN_WIDGET_HEIGHT);
  const [iframeReady, setIframeReady] = React2.useState(false);
  const iframeRef = React2.useRef(null);
  const readyRef = React2.useRef(false);
  const lastStreamSentRef = React2.useRef("");
  const settledCodeSentRef = React2.useRef(null);
  const latestPhaseRef = React2.useRef(phase);
  const latestWidgetCodeRef = React2.useRef(widgetCode);
  const sendPromptRef = React2.useRef(sendPrompt);
  latestPhaseRef.current = phase;
  latestWidgetCodeRef.current = widgetCode;
  sendPromptRef.current = sendPrompt;
  const postToIframe = React2.useCallback((message, transfer) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    if (transfer && transfer.length > 0) {
      win.postMessage(message, "*", transfer);
    } else {
      win.postMessage(message, "*");
    }
  }, []);
  React2.useEffect(() => {
    readyRef.current = false;
    setIframeReady(false);
    lastStreamSentRef.current = "";
    settledCodeSentRef.current = null;
    const onMessage = (event) => {
      const targetWindow = iframeRef.current?.contentWindow;
      if (!targetWindow || event.source !== targetWindow) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;
      if (data.frameId !== frameId) return;
      if (data.type === "widget:ready") {
        if (readyRef.current) return;
        readyRef.current = true;
        setIframeReady(true);
        const currentTheme = readHostWidgetTheme();
        postToIframe({ type: "widget:theme", frameId, ...currentTheme });
        const currentPhase = latestPhaseRef.current;
        const currentCode = latestWidgetCodeRef.current;
        if (currentPhase === "preparing") {
          const sanitized = sanitizeStreamingMarkup(currentCode);
          lastStreamSentRef.current = sanitized;
          if (sanitized.length > 0) {
            postToIframe({
              type: "widget:render",
              frameId,
              mode: "stream",
              markup: sanitized
            });
          }
        } else if (currentCode.trim().length > 0) {
          settledCodeSentRef.current = currentCode;
          const settled = parseSettledWidget(currentCode);
          postToIframe({
            type: "widget:render",
            frameId,
            mode: "final",
            markup: settled.markup,
            externalScripts: settled.externalScripts,
            inlineScripts: settled.inlineScripts
          });
        }
        return;
      }
      if (data.type === "widget:resize") {
        const rawHeight = Number(data.height);
        if (!Number.isFinite(rawHeight)) return;
        const clamped = Math.min(
          MAX_WIDGET_HEIGHT,
          Math.max(MIN_WIDGET_HEIGHT, Math.ceil(rawHeight))
        );
        setHeight((prev) => prev === clamped ? prev : clamped);
        return;
      }
      if (data.type === "widget:sendPrompt") {
        const rawPrompt = data.prompt;
        if (typeof rawPrompt !== "string") return;
        const trimmed = rawPrompt.trim();
        if (!trimmed) return;
        const dispatch = sendPromptRef.current;
        if (!dispatch) return;
        void dispatch(trimmed).catch((err) => {
          console.error("[dsh-plugin-visualizer] window.sendPrompt failed:", err);
        });
      }
    };
    window.addEventListener("message", onMessage);
    postToIframe({ type: "widget:ping", frameId });
    const unsubscribeTheme = subscribeHostWidgetTheme((snapshot) => {
      if (!readyRef.current) return;
      postToIframe({ type: "widget:theme", frameId, ...snapshot });
    });
    return () => {
      window.removeEventListener("message", onMessage);
      unsubscribeTheme();
      if (readyRef.current) {
        postToIframe({ type: "widget:revoke-assets", frameId });
      }
      readyRef.current = false;
    };
  }, [frameId, postToIframe]);
  React2.useEffect(() => {
    if (!iframeReady || !readyRef.current) return;
    if (phase === "preparing") {
      if (settledCodeSentRef.current !== null) return;
      const sanitized = sanitizeStreamingMarkup(widgetCode);
      if (sanitized === lastStreamSentRef.current) return;
      lastStreamSentRef.current = sanitized;
      postToIframe({
        type: "widget:render",
        frameId,
        mode: "stream",
        markup: sanitized
      });
      return;
    }
    if (!widgetCode.trim()) return;
    if (settledCodeSentRef.current === widgetCode) return;
    settledCodeSentRef.current = widgetCode;
    lastStreamSentRef.current = "";
    const settled = parseSettledWidget(widgetCode);
    postToIframe({
      type: "widget:render",
      frameId,
      mode: "final",
      markup: settled.markup,
      externalScripts: settled.externalScripts,
      inlineScripts: settled.inlineScripts
    });
  }, [frameId, iframeReady, phase, postToIframe, widgetCode]);
  React2.useEffect(() => {
    if (!iframeReady || !readyRef.current) return;
    if (phase === "preparing") return;
    if (!widgetCode.trim()) return;
    const { markup } = parseSettledWidget(widgetCode);
    if (!markup) return;
    const controller = new AbortController();
    void fetchLocalWorkspaceImages(markup, {
      cwd,
      home,
      signal: controller.signal,
      onAssetLoaded: (asset) => {
        if (controller.signal.aborted || !readyRef.current) return;
        postToIframe(
          {
            type: "widget:asset-blob",
            frameId,
            rawPath: asset.rawPath,
            buffer: asset.buffer,
            mimeType: asset.mimeType
          },
          [asset.buffer]
        );
      }
    });
    return () => {
      controller.abort();
    };
  }, [cwd, frameId, home, iframeReady, phase, postToIframe, widgetCode]);
  if (!widgetCode.trim() && errorText !== void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dsh-visualizer-widget-shell", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dsh-visualizer-widget-error", children: errorText || fallbackError }) });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: "dsh-visualizer-widget-shell", children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "iframe",
    {
      ref: iframeRef,
      title: resolvedTitle,
      className: "dsh-visualizer-widget-frame",
      sandbox: "allow-scripts",
      srcDoc: initialSrcdoc,
      scrolling: "no",
      style: { height: `${height}px` },
      onLoad: () => {
        if (!readyRef.current) postToIframe({ type: "widget:ping", frameId });
      }
    },
    frameId
  ) });
}

// src/client/VisualizerChatNode.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function VisualizerChatNode(props) {
  const { sessionId, useSessions, visualizerHome, visualizerLocale, visualizerSendPrompt } = props;
  const t = useVisualizerTranslator(visualizerLocale);
  const storeCwd = typeof useSessions === "function" ? useSessions((state) => sessionId ? state.byId[sessionId]?.cwd : void 0) : void 0;
  const record = props.node?.data;
  if (!isVisualizerWidgetRecord(record)) {
    return null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "dsh-visualizer-chat-node", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    WidgetSandbox,
    {
      widgetId: record.id,
      title: record.title,
      widgetCode: record.widget_code,
      phase: "result",
      cwd: record.cwd ?? props.cwd ?? storeCwd,
      home: visualizerHome,
      sendPrompt: visualizerSendPrompt,
      fallbackTitle: t("widget.defaultTitle"),
      fallbackError: t("widget.error")
    }
  ) });
}

// src/client/WidgetToolView.tsx
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime4 = require("react/jsx-runtime");
function extractWidgetTitle(props) {
  const argTitle = props.block.args.text("title");
  if (typeof argTitle === "string" && argTitle.trim().length > 0) {
    return argTitle.trim();
  }
  const raw = props.phase === "result" ? props.block.call?.argsRaw : props.phase === "start" ? props.block.argsRaw : void 0;
  if (typeof raw === "string" && raw.length > 0) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed.title === "string" && parsed.title.trim().length > 0) {
        return parsed.title.trim();
      }
    } catch {
    }
  }
  return "";
}
function extractFailureDetails(props) {
  if (props.phase !== "result") return "";
  const isStopped = props.block.error?.code === "interrupted";
  if (!props.block.isError && !isStopped) return "";
  if (typeof props.block.error?.reason === "string" && props.block.error.reason.trim().length > 0) {
    return props.block.error.reason.trim();
  }
  const textParts = [];
  for (const item of props.block.content) {
    if (item && item.type === "text" && typeof item.text === "string" && item.text.trim().length > 0) {
      textParts.push(item.text.trim());
    }
  }
  if (textParts.length > 0) {
    return textParts.join("\n");
  }
  if (props.block.error) {
    return `${props.block.error.name}: ${props.block.error.code}`;
  }
  return "";
}
function WidgetToolView(props) {
  const { expanded, toggle } = props.useDisclosure();
  const t = useVisualizerTranslator(props.localeService);
  const widgetTitle = extractWidgetTitle(props);
  const failureDetails = extractFailureDetails(props);
  const isRunning = props.phase === "preparing" || props.phase === "start";
  const isStopped = props.phase === "result" && props.block.error?.code === "interrupted";
  const isError = props.phase === "result" && props.block.isError && !isStopped;
  const statusTitle = isRunning ? t("widget.preparing") : isStopped ? t("widget.stopped") : isError ? t("widget.error") : t("widget.done");
  const expandable = failureDetails.length > 0;
  const collapsedTitle = widgetTitle ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "dsh-visualizer-widget-title-tag", children: widgetTitle }) : null;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
    import_dsh_client_ui_primitives2.DisclosureRow,
    {
      icon: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives2.IconEyeOutlineRegular, { size: 16 }),
      title: statusTitle,
      open: expanded && expandable,
      expandable,
      onToggle: toggle,
      running: isRunning,
      expandOnRowClick: expandable,
      keepContentWhenOpen: true,
      collapsedContent: collapsedTitle,
      children: expandable ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "dsh-visualizer-guide-body", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("pre", { className: "dsh-visualizer-guide-pre", children: failureDetails }) }) : null
    }
  );
}

// src/client/index.ts
var name = "dsh-plugin-visualizer";
var inject = ["slots", "sessions", "uiConversation"];
function createPromptSender(ctx, sessionId) {
  return async (prompt) => {
    const scoped = ctx.sessions.scope(sessionId);
    const conversation = scoped?.get("conversation");
    if (!conversation || typeof conversation.send !== "function") {
      throw new Error(`Conversation service unavailable for session ${sessionId}`);
    }
    await conversation.send(prompt);
  };
}
function resolveOptionalHome(ctx) {
  const remote = ctx.get?.("remote");
  const home = remote?.$host?.home;
  return typeof home === "string" && home.length > 0 ? home : void 0;
}
function resolveOptionalLocale(ctx) {
  return ctx.get?.("locale");
}
function apply(ctx) {
  ctx.effect(() => mountPluginStyles(), "dsh-plugin-visualizer: styles");
  const initialLocale = resolveOptionalLocale(ctx);
  if (initialLocale && typeof initialLocale.register === "function") {
    ctx.effect(
      () => initialLocale.register?.(VISUALIZER_LOCALE_NS, VISUALIZER_LOCALE_DICTS),
      "dsh-plugin-visualizer: locales"
    );
  }
  ctx.uiConversation.events.register(visualizerDefinition);
  ctx.slots.inject(
    "conversation.chat.node",
    () => ctx.slots.register(
      {
        name: "conversation.chat.node",
        key: VISUALIZER_NODE_KIND,
        inject: (sessionId) => ({
          visualizerSendPrompt: createPromptSender(ctx, sessionId),
          visualizerHome: resolveOptionalHome(ctx),
          visualizerLocale: resolveOptionalLocale(ctx)
        })
      },
      VisualizerChatNode
    )
  );
  ctx.slots.inject("tool.call.toolview", function* () {
    yield ctx.slots.register(
      {
        name: "tool.call.toolview",
        key: "visualizer_read_me",
        inject: () => ({
          localeService: resolveOptionalLocale(ctx)
        })
      },
      GuideToolView
    );
    yield ctx.slots.register(
      {
        name: "tool.call.toolview",
        key: "render_widget",
        inject: () => ({
          localeService: resolveOptionalLocale(ctx)
        })
      },
      WidgetToolView
    );
  });
}
return module.exports; } });
//# sourceMappingURL=client.js.map
