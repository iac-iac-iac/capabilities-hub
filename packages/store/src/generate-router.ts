import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import matter from "gray-matter";
import { extractJsonString } from "./ai-json.js";
import { resolveActiveProviderSettings } from "./ai-providers.js";
import { normalizeAiConfig } from "./ai-config.js";
import { chatCompletion } from "./chat.js";
import {
  buildCompactList,
  MAX_ORGANIZE_ITEMS,
  readProjectHint,
} from "./organize-catalog.js";
import { getProfile } from "./profiles.js";
import type {
  EnrichedCapability,
  HubConfig,
  RouterAiPayload,
  RouterGenerateRequest,
  RouterGenerateResult,
  RouterMcpEntry,
  RouterSkillEntry,
} from "./types.js";

export const ROUTER_SYSTEM_PROMPT = `You generate a project router skill for Cursor agents.
Return ONLY valid JSON matching this schema (no markdown, no commentary):
{
  "description": "1-3 English sentences for YAML frontmatter — when the agent should auto-invoke this router",
  "whenToUse": "English paragraph: when the agent should read this router skill explicitly",
  "includedSkills": [{ "name": "exact skill name from input", "reason": "when to use in this project" }],
  "includedMcp": [{ "name": "exact MCP server name from input", "reason": "when to use — mention GetMcpTools first" }],
  "excludedPatterns": ["patterns or skill names to avoid auto-invoking"]
}
Rules:
- Use ONLY capability names from the input list.
- Pick the most relevant skills and MCP servers for the workspace context.
- description is critical for agent auto-invoke — be specific to the project.
- Practical tone, no marketing.`;

export const DEFAULT_ROUTER_NAME = "project-router";
export const CURSOR_SKILLS_DIR = ".cursor/skills";
export const SKILL_FILENAME = "SKILL.md";

export interface GenerateRouterOptions {
  capabilities: EnrichedCapability[];
  config: HubConfig;
  request: RouterGenerateRequest;
  hubDir?: string;
}

export interface RenderRouterSkillMdOptions {
  routerName: string;
  projectName: string;
  description: string;
  whenToUse: string;
  includedSkills: RouterSkillEntry[];
  includedMcp: RouterMcpEntry[];
  excludedPatterns: string[];
  userNotes?: string;
}

export function slugifyRouterName(input: string): string {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!slug) return DEFAULT_ROUTER_NAME;
  return slug.endsWith("-router") ? slug : `${slug}-router`;
}

export async function resolveProjectName(workspace: string): Promise<string> {
  try {
    const pkgRaw = await readFile(join(workspace, "package.json"), "utf-8");
    const pkg = JSON.parse(pkgRaw) as { name?: string };
    if (pkg.name?.trim()) return pkg.name.trim();
  } catch {
    /* optional */
  }

  return basename(workspace);
}

export function resolveRouterFilePath(
  workspace: string,
  routerName: string,
): string {
  return join(workspace, CURSOR_SKILLS_DIR, routerName, SKILL_FILENAME);
}

export function selectCapabilities(
  all: EnrichedCapability[],
  request: RouterGenerateRequest,
): EnrichedCapability[] {
  if (request.mode === "ai-full") {
    if (request.capabilityIds?.length) {
      const idSet = new Set(request.capabilityIds);
      return all.filter((c) => idSet.has(c.id));
    }
    return all;
  }

  if (!request.capabilityIds?.length) {
    throw new Error(
      `Router: для режима ${request.mode} нужен непустой capabilityIds`,
    );
  }

  const idSet = new Set(request.capabilityIds);
  return all.filter((c) => idSet.has(c.id));
}

function skillReason(cap: EnrichedCapability): string {
  return (
    cap.overlay.whenToUse?.trim() ||
    cap.description?.trim().slice(0, 120) ||
    "Listed in project router"
  );
}

export function buildTemplatePayload(
  caps: EnrichedCapability[],
  projectName: string,
  userNotes?: string,
): {
  description: string;
  whenToUse: string;
  includedSkills: RouterSkillEntry[];
  includedMcp: RouterMcpEntry[];
  excludedPatterns: string[];
  userNotes?: string;
} {
  const includedSkills: RouterSkillEntry[] = [];
  const includedMcp: RouterMcpEntry[] = [];

  for (const cap of caps) {
    if (cap.kind === "skill" || cap.kind === "builtin-skill") {
      includedSkills.push({
        name: cap.name,
        path: cap.primarySource.path,
        reason: skillReason(cap),
      });
    } else if (cap.kind === "mcp-server") {
      includedMcp.push({
        name: cap.name,
        reason: `${skillReason(cap)} — call GetMcpTools first`,
      });
    }
  }

  const description = `Project router for ${projectName}. Read when working in this repository to find the right skills and MCP servers.`;
  const whenToUse = `Read this router when starting work in ${projectName} or when unsure which project-specific skills or MCP servers to use.`;

  return {
    description,
    whenToUse,
    includedSkills,
    includedMcp,
    excludedPatterns: [],
    userNotes: userNotes?.trim() || undefined,
  };
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function renderSkillsTable(skills: RouterSkillEntry[]): string {
  if (skills.length === 0) {
    return "_No skills listed._\n";
  }

  const rows = skills.map(
    (s) => `| \`${escapeTableCell(s.name)}\` | ${escapeTableCell(s.reason)} |`,
  );
  return ["| Skill | When |", "|-------|------|", ...rows].join("\n") + "\n";
}

function renderMcpTable(mcp: RouterMcpEntry[]): string {
  if (mcp.length === 0) {
    return "_No MCP servers listed._\n";
  }

  const rows = mcp.map(
    (s) => `| \`${escapeTableCell(s.name)}\` | ${escapeTableCell(s.reason)} |`,
  );
  return ["| Server | When |", "|--------|------|", ...rows].join("\n") + "\n";
}

function renderExcludedList(patterns: string[]): string {
  if (patterns.length === 0) {
    return "General-purpose skills not listed above — do not auto-invoke unless the user asks.\n";
  }

  return patterns.map((p) => `- ${p}`).join("\n") + "\n";
}

export function renderRouterSkillMd(options: RenderRouterSkillMdOptions): string {
  const body = [
    `# Project router: ${options.projectName}`,
    "",
    "Generated by Capabilities Hub. Edit freely; re-export may overwrite sections below.",
    "",
    "## When to use this skill",
    "",
    options.whenToUse,
    "",
    "## Skills for this project",
    "",
    renderSkillsTable(options.includedSkills).trimEnd(),
    "",
    "## MCP servers",
    "",
    renderMcpTable(options.includedMcp).trimEnd(),
    "",
    "## Do not auto-invoke here",
    "",
    renderExcludedList(options.excludedPatterns).trimEnd(),
    "",
    "## User notes",
    "",
    options.userNotes?.trim() || "_None._",
    "",
  ].join("\n");

  return matter.stringify(body, {
    name: options.routerName,
    description: options.description,
  });
}

export function buildRouterUserPrompt(
  compactList: ReturnType<typeof buildCompactList>,
  options: {
    workspace: string;
    projectHint?: string;
    userNotes?: string;
    mode: RouterGenerateRequest["mode"];
  },
): string {
  return [
    `Workspace: ${options.workspace}`,
    `Mode: ${options.mode}`,
    options.projectHint ? `Project context:\n${options.projectHint}` : "",
    options.userNotes ? `User notes:\n${options.userNotes}` : "",
    "Capabilities JSON:",
    JSON.stringify(compactList, null, 2),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function nameIndex(caps: EnrichedCapability[]): Map<string, EnrichedCapability> {
  const map = new Map<string, EnrichedCapability>();
  for (const cap of caps) {
    map.set(cap.name.toLowerCase(), cap);
  }
  return map;
}

function normalizeSkillEntries(
  items: unknown,
  byName: Map<string, EnrichedCapability>,
): Array<{ name: string; reason: string }> {
  if (!Array.isArray(items)) return [];

  const result: Array<{ name: string; reason: string }> = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name.trim() : "";
    if (!name || !byName.has(name.toLowerCase())) continue;
    const reason =
      typeof row.reason === "string" && row.reason.trim()
        ? row.reason.trim()
        : "Recommended for this project";
    result.push({ name, reason });
  }
  return result;
}

export function parseRouterResponse(
  raw: string,
  caps: EnrichedCapability[],
): RouterAiPayload {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(extractJsonString(raw)) as Record<string, unknown>;
  } catch {
    throw new Error("Router: не удалось распарсить JSON из ответа AI");
  }

  const description =
    typeof parsed.description === "string" ? parsed.description.trim() : "";
  const whenToUse =
    typeof parsed.whenToUse === "string" ? parsed.whenToUse.trim() : "";

  if (!description) {
    throw new Error("Router: ответ AI не содержит description");
  }
  if (!whenToUse) {
    throw new Error("Router: ответ AI не содержит whenToUse");
  }

  const byName = nameIndex(caps);
  const includedSkills = normalizeSkillEntries(parsed.includedSkills, byName);
  const includedMcp = normalizeSkillEntries(parsed.includedMcp, byName);

  const excludedPatterns = Array.isArray(parsed.excludedPatterns)
    ? parsed.excludedPatterns
        .filter((p): p is string => typeof p === "string")
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  return {
    description,
    whenToUse,
    includedSkills,
    includedMcp,
    excludedPatterns,
  };
}

function payloadToEntries(
  payload: RouterAiPayload,
  caps: EnrichedCapability[],
): {
  includedSkills: RouterSkillEntry[];
  includedMcp: RouterMcpEntry[];
  excludedPatterns: string[];
} {
  const byName = nameIndex(caps);

  const includedSkills: RouterSkillEntry[] = payload.includedSkills.map(
    (s) => {
      const cap = byName.get(s.name.toLowerCase())!;
      return {
        name: s.name,
        path: cap.primarySource.path,
        reason: s.reason,
      };
    },
  );

  const includedMcp: RouterMcpEntry[] = payload.includedMcp.map((m) => ({
    name: m.name,
    reason: m.reason,
  }));

  return {
    includedSkills,
    includedMcp,
    excludedPatterns: payload.excludedPatterns,
  };
}

async function readPreviousContent(filePath: string): Promise<string | undefined> {
  try {
    return await readFile(filePath, "utf-8");
  } catch {
    return undefined;
  }
}

async function resolveProfileRequest(
  request: RouterGenerateRequest,
  hubDir?: string,
): Promise<RouterGenerateRequest> {
  const profileId = request.profileId?.trim();
  if (!profileId) return request;

  const profile = await getProfile(profileId, hubDir);
  if (!profile) {
    throw new Error(`Profiles: профиль «${profileId}» не найден`);
  }
  if (!profile.capabilityIds.length) {
    throw new Error(`Profiles: профиль «${profileId}» пуст`);
  }

  return {
    ...request,
    capabilityIds: [...profile.capabilityIds],
  };
}

export async function generateRouter(
  options: GenerateRouterOptions,
): Promise<RouterGenerateResult> {
  const { capabilities, config, hubDir } = options;
  const request = await resolveProfileRequest(options.request, hubDir);

  const workspace = request.workspace?.trim();
  if (!workspace) {
    throw new Error("Router: workspace обязателен");
  }

  const selected = selectCapabilities(capabilities, request);
  if (selected.length === 0) {
    throw new Error("Router: пустой список capabilities после фильтра");
  }

  if (request.mode === "ai-full" || request.mode === "ai-selection") {
    const compactCount = buildCompactList(selected).length;
    if (compactCount > MAX_ORGANIZE_ITEMS) {
      throw new Error(
        `Router: слишком много capabilities (${compactCount}). Лимит: ${MAX_ORGANIZE_ITEMS}. Используйте фильтр capabilityIds.`,
      );
    }
  }

  const projectName = await resolveProjectName(workspace);
  const routerName = slugifyRouterName(projectName);
  const filePath = resolveRouterFilePath(workspace, routerName);
  const previous = await readPreviousContent(filePath);
  const dryRun = request.dryRun ?? true;

  if (request.mode === "template") {
    const template = buildTemplatePayload(
      selected,
      projectName,
      request.userNotes,
    );
    const content = renderRouterSkillMd({
      routerName,
      projectName,
      description: template.description,
      whenToUse: template.whenToUse,
      includedSkills: template.includedSkills,
      includedMcp: template.includedMcp,
      excludedPatterns: template.excludedPatterns,
      userNotes: template.userNotes,
    });

    return {
      routerName,
      filePath,
      description: template.description,
      includedSkills: template.includedSkills,
      includedMcp: template.includedMcp,
      excludedPatterns: template.excludedPatterns,
      content,
      previous,
      dryRun,
    };
  }

  const ai = normalizeAiConfig(config.ai);
  const { provider, settings } = resolveActiveProviderSettings(ai);

  const compactList = buildCompactList(selected);
  const projectHint = await readProjectHint(workspace);

  const raw = await chatCompletion({
    provider,
    settings,
    messages: [
      { role: "system", content: ROUTER_SYSTEM_PROMPT },
      {
        role: "user",
        content: buildRouterUserPrompt(compactList, {
          workspace,
          projectHint,
          userNotes: request.userNotes,
          mode: request.mode,
        }),
      },
    ],
    temperature: 0.2,
  });

  const payload = parseRouterResponse(raw, selected);
  const entries = payloadToEntries(payload, selected);

  const content = renderRouterSkillMd({
    routerName,
    projectName,
    description: payload.description,
    whenToUse: payload.whenToUse,
    includedSkills: entries.includedSkills,
    includedMcp: entries.includedMcp,
    excludedPatterns: entries.excludedPatterns,
    userNotes: request.userNotes,
  });

  return {
    routerName,
    filePath,
    description: payload.description,
    includedSkills: entries.includedSkills,
    includedMcp: entries.includedMcp,
    excludedPatterns: entries.excludedPatterns,
    content,
    previous,
    dryRun,
  };
}
