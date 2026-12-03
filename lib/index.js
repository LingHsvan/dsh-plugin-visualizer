// src/index.ts
import { defineTool, ToolArgsError } from "@deepseek-ai/dsh-tools";

// src/guide.ts
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
var VISUALIZER_MODULES = ["diagram", "mockup", "interactive", "chart", "art"];
var BASE_SECTIONS = [
  "getCoreDesignSystem",
  "getColorPalette",
  "getSvgSetup"
];
var MODULE_SECTION_MAP = {
  diagram: ["getDiagramTypes"],
  mockup: ["getUIComponents", "getInteractiveGuidance"],
  interactive: ["getUIComponents", "getInteractiveGuidance"],
  chart: ["getUIComponents", "getChartJsRules", "getD3ChoroplethRules"],
  art: ["getArtGuidance"]
};
var ALL_EXPECTED_SECTIONS = [
  ...BASE_SECTIONS,
  "getDiagramTypes",
  "getUIComponents",
  "getInteractiveGuidance",
  "getChartJsRules",
  "getD3ChoroplethRules",
  "getArtGuidance"
];
var VALID_MODULE_SET = new Set(VISUALIZER_MODULES);
function isVisualizerModule(value) {
  return typeof value === "string" && VALID_MODULE_SET.has(value);
}
function parseGuideSections(markdown) {
  const markerRegex = /<!--\s*source:\s*([A-Za-z0-9_]+)\s*-->/g;
  const matches = [];
  let match;
  while ((match = markerRegex.exec(markdown)) !== null) {
    const name2 = match[1];
    if (!name2) continue;
    matches.push({
      name: name2,
      markerStart: match.index,
      contentStart: match.index + match[0].length
    });
  }
  const sections = /* @__PURE__ */ new Map();
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i];
    const next = matches[i + 1];
    const rawSlice = markdown.slice(current.contentStart, next ? next.markerStart : markdown.length);
    const cleaned = next ? rawSlice.replace(/\r?\n\s*---\s*$/, "").trim() : rawSlice.replace(/\r?\n\s*---\s*(?:\r?\n[\s\S]*)?$/, "").trim();
    sections.set(current.name, cleaned);
  }
  const missing = ALL_EXPECTED_SECTIONS.filter((key) => !sections.get(key));
  if (missing.length > 0) {
    throw new Error(`Visualization guide missing expected sections: ${missing.join(", ")}`);
  }
  return sections;
}
function resolveSectionNames(modules) {
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  const pushUnique = (sectionName) => {
    if (!seen.has(sectionName)) {
      seen.add(sectionName);
      ordered.push(sectionName);
    }
  };
  for (const base of BASE_SECTIONS) {
    pushUnique(base);
  }
  for (const mod of modules) {
    for (const sectionName of MODULE_SECTION_MAP[mod]) {
      pushUnique(sectionName);
    }
  }
  return ordered;
}
function buildVisualizerGuide(sections, modules) {
  const sectionNames = resolveSectionNames(modules);
  const chunks = [];
  for (const sectionName of sectionNames) {
    const content = sections.get(sectionName);
    if (!content) {
      throw new Error(`Missing parsed visualization section: ${sectionName}`);
    }
    chunks.push(content);
  }
  return {
    sectionNames,
    guide: chunks.join("\n\n---\n\n")
  };
}
async function loadGuideSections(guidePath) {
  const resolvedPath = guidePath ?? fileURLToPath(new URL("../assets/WorkBuddy-\u53EF\u89C6\u5316\u6307\u5357.md", import.meta.url));
  const markdown = await readFile(resolvedPath, "utf8");
  return parseGuideSections(markdown);
}

// src/index.ts
var name = "dsh-plugin-visualizer";
var inject = ["tools"];
function createVisualizerTools(options) {
  let cachedSectionsPromise;
  const getSections = async () => {
    if (!cachedSectionsPromise) {
      cachedSectionsPromise = loadGuideSections(options?.guidePath).catch((err) => {
        cachedSectionsPromise = void 0;
        throw err;
      });
    }
    return cachedSectionsPromise;
  };
  const readMeTool = defineTool({
    name: "visualizer_read_me",
    description: "Load visual design rules before calling `render_widget`. Call this tool whenever you need to render a diagram, flowchart, architecture diagram, interactive widget, UI mockup, Chart.js/D3 chart, or SVG illustration. Pass all applicable modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), then call `render_widget` with a pure visual HTML/SVG fragment and keep explanatory prose in your normal assistant response.",
    parameters: {
      modules: {
        type: "array",
        required: true,
        description: "Non-empty list of guideline modules to load: `diagram`, `mockup`, `interactive`, `chart`, or `art`.",
        items: {
          type: "string",
          enum: VISUALIZER_MODULES
        }
      }
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          modules: {
            type: "array",
            required: true,
            items: { type: "string" }
          },
          sections: {
            type: "array",
            required: true,
            items: { type: "string" }
          },
          guide: {
            type: "string",
            required: true
          }
        }
      },
      render: (_args, value) => [{ type: "text", text: value.guide }]
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      exec.signal?.throwIfAborted?.();
      const rawModules = args.modules;
      if (!Array.isArray(rawModules) || rawModules.length === 0) {
        throw new ToolArgsError(["modules must be a non-empty array"]);
      }
      const modules = [];
      const seenModules = /* @__PURE__ */ new Set();
      for (const entry of rawModules) {
        if (!isVisualizerModule(entry)) {
          throw new ToolArgsError([
            `invalid module ${JSON.stringify(entry)}; expected one of: ${VISUALIZER_MODULES.join(", ")}`
          ]);
        }
        if (!seenModules.has(entry)) {
          seenModules.add(entry);
          modules.push(entry);
        }
      }
      const sections = await getSections();
      exec.signal?.throwIfAborted?.();
      const { sectionNames, guide } = buildVisualizerGuide(sections, modules);
      return {
        modules,
        sections: sectionNames,
        guide
      };
    }
  });
  const renderWidgetTool = defineTool({
    name: "render_widget",
    description: "Render an interactive HTML/SVG/Chart.js/D3 visual widget inline in the conversation UI. Always call `visualizer_read_me` first so your markup uses the exact CSS variables, theme-aware palette, and SVG setup rules. Pass raw HTML/SVG fragment (plus inline `<style>` / `<script>` tags if needed) inside `widget_code`, without markdown code fences or `<!DOCTYPE>` wrappers; write all narrative explanations in regular reply text.",
    parameters: {
      title: {
        type: "string",
        required: true,
        description: "Concise title describing the widget content (for accessibility and frame labeling)."
      },
      widget_code: {
        type: "string",
        required: true,
        description: 'Pure HTML or `<svg>...</svg>` fragment mounted inside `<div id="root"></div>`. No markdown fences.'
      }
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ok: {
            type: "boolean",
            required: true
          },
          title: {
            type: "string",
            required: true
          }
        }
      },
      render: (_args, value) => [{ type: "text", text: `Rendered widget: ${value.title}` }]
    },
    async execute(args, exec) {
      exec.signal?.throwIfAborted?.();
      if (typeof args.title !== "string" || args.title.trim().length === 0) {
        throw new ToolArgsError(["title must be a non-empty string"]);
      }
      if (typeof args.widget_code !== "string" || args.widget_code.trim().length === 0) {
        throw new ToolArgsError(["widget_code must be a non-empty HTML/SVG fragment"]);
      }
      return {
        ok: true,
        title: args.title.trim()
      };
    }
  });
  return [readMeTool, renderWidgetTool];
}
function apply(ctx) {
  const tools = createVisualizerTools();
  for (const tool of tools) {
    ctx.tools.register(tool);
  }
}
export {
  VISUALIZER_MODULES,
  apply,
  buildVisualizerGuide,
  createVisualizerTools,
  inject,
  isVisualizerModule,
  loadGuideSections,
  name,
  parseGuideSections,
  resolveSectionNames
};
//# sourceMappingURL=index.js.map
