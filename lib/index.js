// src/index.ts
import { randomUUID } from "node:crypto";
import * as dshSession from "@deepseek-ai/dsh-session";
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
  const resolvedPath = guidePath ?? fileURLToPath(new URL("../assets/visualizer-guidelines.md", import.meta.url));
  const markdown = await readFile(resolvedPath, "utf8");
  return parseGuideSections(markdown);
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

// src/skill.ts
import { readFile as readFile2 } from "node:fs/promises";
import { fileURLToPath as fileURLToPath2 } from "node:url";
var VISUALIZER_SKILL_PROVIDER_NAME = "dsh-plugin-visualizer";
var BUNDLED_SKILL_RANK = 600;
var SKILL_BODY_URL = new URL("../assets/visualizer.skill.md", import.meta.url);
var RESOURCE_BASE = {
  kind: "directory",
  path: fileURLToPath2(new URL("../assets/", import.meta.url))
};
var INVOCATION = { modelInvocable: true, userInvocable: true };
function parseVisualizerSkill(markdown) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(markdown);
  if (!frontmatter) {
    throw new Error("Visualizer skill is missing YAML frontmatter");
  }
  const metadata = frontmatter[1];
  const name2 = /^name:\s*(.+)$/m.exec(metadata)?.[1]?.trim();
  const description = /^description:\s*(.+)$/m.exec(metadata)?.[1]?.trim();
  if (!name2 || !description) {
    throw new Error("Visualizer skill frontmatter must define name and description");
  }
  return {
    name: name2,
    description,
    body: markdown.slice(frontmatter[0].length).trim()
  };
}
async function readVisualizerSkill(signal) {
  signal?.throwIfAborted();
  const markdown = await readFile2(SKILL_BODY_URL, { encoding: "utf8", signal });
  signal?.throwIfAborted();
  return parseVisualizerSkill(markdown);
}
function createCandidate(skill) {
  return {
    name: skill.name,
    description: skill.description,
    invocation: INVOCATION,
    provider: VISUALIZER_SKILL_PROVIDER_NAME,
    source: "bundled",
    resourceBase: RESOURCE_BASE,
    rank: BUNDLED_SKILL_RANK,
    locator: SKILL_BODY_URL
  };
}
var provider = {
  name: VISUALIZER_SKILL_PROVIDER_NAME,
  async list(options) {
    return [createCandidate(await readVisualizerSkill(options?.signal))];
  },
  async get(_candidate, options) {
    const skill = await readVisualizerSkill(options?.signal);
    return {
      name: skill.name,
      description: skill.description,
      invocation: INVOCATION,
      provider: VISUALIZER_SKILL_PROVIDER_NAME,
      source: "bundled",
      resourceBase: RESOURCE_BASE,
      content: skill.body
    };
  }
};
function registerVisualizerSkillProvider(ctx) {
  const skills = ctx.skills;
  return skills.registerProvider(() => provider);
}

// src/index.ts
var name = "dsh-plugin-visualizer";
var inject = ["tools", "skills"];
function resolveTurnFromContext(ctx, session) {
  const ctxWithGet = ctx;
  const agents = ctxWithGet.get?.("agents");
  if (!agents || typeof agents.turnBoundaryOf !== "function") {
    return void 0;
  }
  try {
    const boundary = agents.turnBoundaryOf(session);
    if (boundary && boundary.openTurnStartSeq !== null && typeof boundary.lastTurn === "number" && Number.isFinite(boundary.lastTurn)) {
      return boundary.lastTurn;
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function resolveTurnFromSession(session) {
  const events = typeof session.snapshotEvents === "function" ? session.snapshotEvents() : Array.isArray(session.events) ? session.events : void 0;
  if (!events) return void 0;
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const event = events[i];
    if (!event) continue;
    if (event.type === "turn/end") break;
    if (event.type === "turn/start") {
      const turn = event.data?.turn;
      if (typeof turn === "number" && Number.isFinite(turn)) {
        return turn;
      }
      break;
    }
  }
  return void 0;
}
function resolveSessionCwd(session) {
  const headerCwd = session.header?.cwd;
  if (typeof headerCwd === "string" && headerCwd.trim().length > 0) {
    return headerCwd;
  }
  const metaCwd = session.meta?.cwd;
  if (typeof metaCwd === "string" && metaCwd.trim().length > 0) {
    return metaCwd;
  }
  return void 0;
}
function appendWidgetRecord(session, payload) {
  const appendPluginRecord2 = dshSession.appendPluginRecord;
  if (typeof appendPluginRecord2 === "function" && session instanceof dshSession.Session) {
    appendPluginRecord2(session, PLUGIN_WIDGET_EVENT_TYPE, payload);
    return;
  }
  if (typeof session.append === "function") {
    session.append(PLUGIN_WIDGET_EVENT_TYPE, payload);
  }
}
function hasSuccessfulGuideRead(session) {
  const events = typeof session.snapshotEvents === "function" ? session.snapshotEvents() : Array.isArray(session.events) ? session.events : void 0;
  if (!Array.isArray(events)) return false;
  const nativeCallIds = /* @__PURE__ */ new Set();
  for (const event of events) {
    if (!event) continue;
    const data = event.data;
    if (event.type === "tool/ptc-dispatch" && data?.name === "visualizer_read_me" && data.isError === false) {
      return true;
    }
    if (event.type === "tool/call" && data?.name === "visualizer_read_me" && typeof data.callId === "string") {
      nativeCallIds.add(data.callId);
      continue;
    }
    if (event.type === "tool/result") {
      const message = data?.message;
      const callId = message?.source?.callId ?? message?.toolCallId ?? message?.callId;
      if (typeof callId === "string" && nativeCallIds.has(callId) && message?.isError !== true) {
        return true;
      }
    }
  }
  return false;
}
function createVisualizerTools(options) {
  let cachedSectionsPromise;
  const guideReadSessions = /* @__PURE__ */ new WeakSet();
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
    description: "Load visual design rules before calling `render_widget`. Call this tool whenever you need to render a diagram, flowchart, architecture diagram, interactive widget, UI mockup, Chart.js/D3 chart, or SVG illustration. Pass all applicable modules (`diagram`, `mockup`, `interactive`, `chart`, `art`), follow all palette, SVG, and responsive layout rules from the guide, then call `render_widget` with a pure visual HTML/SVG fragment and keep explanatory prose in your normal assistant response.",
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
      const session = exec.agent?.session;
      if (session) {
        guideReadSessions.add(session);
      }
      return {
        modules,
        sections: sectionNames,
        guide
      };
    }
  });
  const renderWidgetTool = defineTool({
    name: "render_widget",
    description: "Render an interactive HTML/SVG/Chart.js/D3 visual widget inline in the conversation UI. Always call `visualizer_read_me` first so your markup uses the exact CSS variables, theme-aware palette, SVG setup, and responsive layout rules. Pass raw HTML/SVG fragment (plus inline `<style>` / `<script>` tags if needed) inside `widget_code`, without markdown code fences or `<!DOCTYPE>` wrappers; write all narrative explanations in regular reply text.",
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
      const title = args.title.trim();
      const session = exec.agent?.session;
      if (session) {
        if (!guideReadSessions.has(session)) {
          if (!hasSuccessfulGuideRead(session)) {
            throw new ToolArgsError([
              "Call `visualizer_read_me` with all applicable modules before calling `render_widget`."
            ]);
          }
          guideReadSessions.add(session);
        }
        const turn = options?.resolveTurn?.(session) ?? resolveTurnFromSession(session);
        const cwd = resolveSessionCwd(session);
        const payload = {
          id: randomUUID(),
          ...turn !== void 0 ? { turn } : {},
          ...typeof exec.callId === "string" && exec.callId.length > 0 ? { callId: exec.callId } : {},
          title,
          widget_code: args.widget_code,
          ...cwd !== void 0 ? { cwd } : {}
        };
        appendWidgetRecord(session, payload);
      }
      return {
        ok: true,
        title
      };
    }
  });
  return [readMeTool, renderWidgetTool];
}
function apply(ctx) {
  registerVisualizerSkillProvider(ctx);
  const tools = createVisualizerTools({
    resolveTurn: (session) => resolveTurnFromContext(ctx, session)
  });
  for (const tool of tools) {
    ctx.tools.register(tool);
  }
}
export {
  PLUGIN_WIDGET_EVENT_TYPE,
  VISUALIZER_MODULES,
  apply,
  buildVisualizerGuide,
  createVisualizerTools,
  inject,
  isVisualizerModule,
  isVisualizerWidgetRecord,
  loadGuideSections,
  name,
  parseGuideSections,
  resolveSectionNames
};
//# sourceMappingURL=index.js.map
