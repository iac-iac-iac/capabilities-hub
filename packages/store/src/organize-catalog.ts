import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseJsonObject } from "./ai-json.js";
import { resolveActiveProviderSettings } from "./ai-providers.js";
import { normalizeAiConfig } from "./ai-config.js";
import { chatCompletion } from "./chat.js";
import { loadOrganizeCache, saveOrganizeCache } from "./organize-cache.js";
import type {
  CleanupAction,
  CompactCapability,
  EnrichedCapability,
  HubConfig,
  OrganizeCatalogOutput,
  OrganizeRequest,
  OrganizeResult,
  TagSuggestion,
} from "./types.js";

export const MAX_ORGANIZE_ITEMS = 150;
export const MAX_COMPACT_DESCRIPTION_CHARS = 200;
export const MAX_README_EXCERPT_CHARS = 800;

const VALID_CLEANUP_ACTIONS: readonly CleanupAction[] = [
  "review_unused",
  "resolve_duplicate",
  "fix_description",
  "resolve_collision",
];

export const ORGANIZE_SYSTEM_PROMPT = `You organize a developer's AI capabilities catalog (skills, MCP servers, rules).
Return ONLY valid JSON matching this schema (no markdown, no commentary):
{
  "summaryRu": "2-4 sentences in Russian for the human",
  "summaryEn": "2-4 sentences in English for the human",
  "groups": [{ "label": "string", "tag": "lowercase-tag", "capabilityIds": ["id"], "description": "optional" }],
  "tagSuggestions": [{ "id": "capability-id", "name": "string", "suggestedTags": ["tag"], "confidence": "high"|"medium"|"low" }],
  "routerCandidates": [{ "id": "capability-id", "name": "string", "reason": "why include in project router" }],
  "cleanupCandidates": [{ "id": "capability-id", "name": "string", "reason": "string", "action": "review_unused"|"resolve_duplicate"|"fix_description"|"resolve_collision" }]
}
Rules:
- Use ONLY capability ids from the input list.
- Group by domain (video, web, meta, mcp, etc.); tags lowercase, no spaces (use hyphens).
- routerCandidates: pick 5-15 most relevant for the workspace context (if provided).
- tagSuggestions: include skills, rules, and MCP — not MCP only. For each grouped capability, suggest at least the group's tag if it has few or no tags in the input.
- cleanupCandidates: flag duplicates, missing descriptions, collisions, likely unused items.
- summaries: practical, no marketing tone.`;

export interface BuildCompactListOptions {
  capabilityIds?: string[];
}

export function buildCompactList(
  capabilities: EnrichedCapability[],
  options: BuildCompactListOptions = {},
): CompactCapability[] {
  let items = capabilities;
  if (options.capabilityIds?.length) {
    const idSet = new Set(options.capabilityIds);
    items = items.filter((c) => idSet.has(c.id));
  }

  return items.map((cap) => ({
    id: cap.id,
    kind: cap.kind,
    name: cap.name,
    description: cap.description?.trim()
      ? cap.description.trim().slice(0, MAX_COMPACT_DESCRIPTION_CHARS)
      : undefined,
    whenToUse: cap.overlay.whenToUse?.trim() || undefined,
    tags: cap.overlay.tags ?? [],
    dedup: cap.dedup
      ? {
          isDuplicate: cap.dedup.isDuplicate,
          duplicateCount: cap.dedup.duplicateCount,
          collision: cap.dedup.collision,
        }
      : undefined,
    markedUnused: cap.overlay.markedUnused || undefined,
  }));
}

export async function readProjectHint(workspace?: string): Promise<string | undefined> {
  if (!workspace?.trim()) return undefined;

  const parts: string[] = [];

  try {
    const pkgRaw = await readFile(join(workspace, "package.json"), "utf-8");
    const pkg = JSON.parse(pkgRaw) as { name?: string; description?: string };
    if (pkg.name) parts.push(`Project: ${pkg.name}`);
    if (pkg.description) parts.push(`Description: ${pkg.description}`);
  } catch {
    /* optional */
  }

  try {
    const readme = await readFile(join(workspace, "README.md"), "utf-8");
    parts.push(`README excerpt:\n${readme.slice(0, MAX_README_EXCERPT_CHARS)}`);
  } catch {
    /* optional */
  }

  return parts.length > 0 ? parts.join("\n\n") : undefined;
}

export function buildOrganizeUserPrompt(
  compactList: CompactCapability[],
  options: {
    projectHint?: string;
    workspace?: string;
    locale?: "ru" | "en";
  },
): string {
  const localeNote =
    options.locale === "en"
      ? "Write summaryEn as the primary summary; summaryRu should also be present."
      : "Write summaryRu as the primary summary; summaryEn should also be present.";

  return [
    options.workspace ? `Workspace: ${options.workspace}` : "",
    options.projectHint ? `Project context:\n${options.projectHint}` : "",
    localeNote,
    "Capabilities JSON:",
    JSON.stringify(compactList, null, 2),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function filterIds(ids: string[], validIds: Set<string>): string[] {
  return ids.filter((id) => validIds.has(id));
}

function normalizeTagSuggestions(
  items: unknown,
  validIds: Set<string>,
  nameById: Map<string, string>,
): TagSuggestion[] {
  if (!Array.isArray(items)) return [];

  const result: TagSuggestion[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id : "";
    if (!validIds.has(id)) continue;

    const tags = Array.isArray(row.suggestedTags)
      ? row.suggestedTags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      : [];

    const confidence = row.confidence;
    const conf =
      confidence === "high" || confidence === "medium" || confidence === "low"
        ? confidence
        : "medium";

    result.push({
      id,
      name: typeof row.name === "string" ? row.name : (nameById.get(id) ?? id),
      suggestedTags: tags,
      confidence: conf,
    });
  }
  return result;
}

export interface ParseOrganizeResponseOptions {
  nameById?: Map<string, string>;
  compactList?: CompactCapability[];
}

function resolveNameById(
  validIds: Set<string>,
  options?: ParseOrganizeResponseOptions,
): Map<string, string> {
  if (options?.nameById) return options.nameById;

  const nameById = new Map<string, string>();
  if (options?.compactList) {
    for (const cap of options.compactList) {
      nameById.set(cap.id, cap.name);
    }
  }
  for (const id of validIds) {
    if (!nameById.has(id)) nameById.set(id, id);
  }
  return nameById;
}

function unwrapOrganizePayload(parsed: Record<string, unknown>): Record<string, unknown> {
  for (const key of ["result", "data", "catalog", "organize"]) {
    const nested = parsed[key];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const obj = nested as Record<string, unknown>;
      if (
        "groups" in obj ||
        "summaryRu" in obj ||
        "summaryEn" in obj ||
        "summary" in obj ||
        "tagSuggestions" in obj
      ) {
        return obj;
      }
    }
  }
  return parsed;
}

function readStringField(
  obj: Record<string, unknown>,
  ...keys: string[]
): string {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

function extractSummaries(parsed: Record<string, unknown>): {
  summaryRu: string;
  summaryEn: string;
} {
  let summaryRu = readStringField(parsed, "summaryRu", "summary_ru", "summaryRU");
  let summaryEn = readStringField(parsed, "summaryEn", "summary_en", "summaryEN");

  const singleSummary = readStringField(parsed, "summary", "overview", "description");
  if (!summaryRu && !summaryEn && singleSummary) {
    summaryRu = singleSummary;
    summaryEn = singleSummary;
  }

  const summaries = parsed.summaries;
  if (summaries && typeof summaries === "object" && !Array.isArray(summaries)) {
    const nested = summaries as Record<string, unknown>;
    if (!summaryRu) {
      summaryRu = readStringField(nested, "ru", "summaryRu", "summary_ru");
    }
    if (!summaryEn) {
      summaryEn = readStringField(nested, "en", "summaryEn", "summary_en");
    }
  }

  return { summaryRu, summaryEn };
}

function buildFallbackSummaries(stats: {
  capabilityCount: number;
  groups: number;
  tagSuggestions: number;
  routerCandidates: number;
}): { summaryRu: string; summaryEn: string } {
  const { capabilityCount, groups, tagSuggestions, routerCandidates } = stats;
  return {
    summaryRu: `Проанализировано ${capabilityCount} capabilities: ${groups} групп, ${tagSuggestions} предложений по тегам, ${routerCandidates} кандидатов для router.`,
    summaryEn: `Analyzed ${capabilityCount} capabilities: ${groups} groups, ${tagSuggestions} tag suggestions, ${routerCandidates} router candidates.`,
  };
}

export function enrichTagSuggestionsFromGroups(
  groups: Array<{
    label: string;
    tag: string;
    capabilityIds: string[];
  }>,
  compactList: CompactCapability[],
  existing: TagSuggestion[],
): TagSuggestion[] {
  const byId = new Map(compactList.map((c) => [c.id, c]));
  const seen = new Set(existing.map((t) => t.id));
  const enriched = [...existing];

  for (const group of groups) {
    const groupTag = group.tag.trim().toLowerCase();
    if (!groupTag) continue;

    for (const id of group.capabilityIds) {
      if (seen.has(id)) continue;
      const cap = byId.get(id);
      if (!cap) continue;

      const hasTag = cap.tags.some((t) => t.toLowerCase() === groupTag);
      if (hasTag) continue;

      enriched.push({
        id,
        name: cap.name,
        suggestedTags: [groupTag],
        confidence: "medium",
      });
      seen.add(id);
    }
  }

  enriched.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return enriched;
}

export function refreshOrganizeTagSuggestions(
  result: OrganizeResult,
  capabilities: EnrichedCapability[],
): OrganizeResult {
  const compactList = buildCompactList(capabilities);
  const validIds = new Set(compactList.map((c) => c.id));
  const existing = result.tagSuggestions.filter((t) => validIds.has(t.id));
  const tagSuggestions = enrichTagSuggestionsFromGroups(
    result.groups,
    compactList,
    existing,
  );
  if (tagSuggestions.length === result.tagSuggestions.length) {
    return result;
  }
  return { ...result, tagSuggestions };
}

export function parseOrganizeResponse(
  raw: string,
  validIds: Set<string>,
  options?: ParseOrganizeResponseOptions,
): Omit<OrganizeResult, "generatedAt" | "workspace" | "dryRun"> {
  let parsed: Record<string, unknown>;
  try {
    parsed = unwrapOrganizePayload(parseJsonObject(raw));
  } catch (e) {
    const detail = e instanceof Error ? e.message : "invalid JSON";
    throw new Error(`Organize: не удалось распарсить JSON из ответа AI (${detail})`);
  }

  const nameById = resolveNameById(validIds, options);

  const groups = Array.isArray(parsed.groups)
    ? parsed.groups
        .map((g) => {
          if (!g || typeof g !== "object") return null;
          const row = g as Record<string, unknown>;
          const capabilityIds = filterIds(
            Array.isArray(row.capabilityIds)
              ? row.capabilityIds.filter((x): x is string => typeof x === "string")
              : [],
            validIds,
          );
          if (capabilityIds.length === 0) return null;
          return {
            label: typeof row.label === "string" ? row.label : "Group",
            tag:
              typeof row.tag === "string"
                ? row.tag.trim().toLowerCase()
                : "other",
            capabilityIds,
            description:
              typeof row.description === "string" ? row.description : undefined,
          };
        })
        .filter((g): g is NonNullable<typeof g> => g !== null)
    : [];

  const tagSuggestions = normalizeTagSuggestions(
    parsed.tagSuggestions,
    validIds,
    nameById,
  );

  const routerCandidates = Array.isArray(parsed.routerCandidates)
    ? parsed.routerCandidates
        .map((r) => {
          if (!r || typeof r !== "object") return null;
          const row = r as Record<string, unknown>;
          const id = typeof row.id === "string" ? row.id : "";
          if (!validIds.has(id)) return null;
          return {
            id,
            name:
              typeof row.name === "string"
                ? row.name
                : (nameById.get(id) ?? id),
            reason: typeof row.reason === "string" ? row.reason : "",
          };
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)
    : [];

  const cleanupCandidates = Array.isArray(parsed.cleanupCandidates)
    ? parsed.cleanupCandidates
        .map((c) => {
          if (!c || typeof c !== "object") return null;
          const row = c as Record<string, unknown>;
          const id = typeof row.id === "string" ? row.id : "";
          if (!validIds.has(id)) return null;
          const action = row.action;
          if (!VALID_CLEANUP_ACTIONS.includes(action as CleanupAction)) {
            return null;
          }
          return {
            id,
            name:
              typeof row.name === "string"
                ? row.name
                : (nameById.get(id) ?? id),
            reason: typeof row.reason === "string" ? row.reason : "",
            action: action as CleanupAction,
          };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null)
    : [];

  let { summaryRu, summaryEn } = extractSummaries(parsed);

  if (!summaryRu && !summaryEn) {
    const hasPayload =
      groups.length > 0 ||
      tagSuggestions.length > 0 ||
      routerCandidates.length > 0 ||
      cleanupCandidates.length > 0;
    if (hasPayload) {
      const fallback = buildFallbackSummaries({
        capabilityCount: validIds.size,
        groups: groups.length,
        tagSuggestions: tagSuggestions.length,
        routerCandidates: routerCandidates.length,
      });
      summaryRu = fallback.summaryRu;
      summaryEn = fallback.summaryEn;
    } else {
      throw new Error("Organize: ответ AI не содержит summaryRu/summaryEn");
    }
  }

  const finalTagSuggestions = options?.compactList
    ? enrichTagSuggestionsFromGroups(groups, options.compactList, tagSuggestions)
    : tagSuggestions;

  return {
    summaryRu: summaryRu || summaryEn,
    summaryEn: summaryEn || summaryRu,
    groups,
    tagSuggestions: finalTagSuggestions,
    routerCandidates,
    cleanupCandidates,
  };
}

export interface OrganizeCatalogOptions {
  capabilities: EnrichedCapability[];
  config: HubConfig;
  request: OrganizeRequest;
  hubDir?: string;
  dryRun?: boolean;
  onPhase?: (phase: "preparing" | "ai" | "saving" | "cached") => void;
}

export async function organizeCatalog(
  options: OrganizeCatalogOptions,
): Promise<OrganizeCatalogOutput> {
  const { capabilities, config, request, hubDir, dryRun = false, onPhase } = options;

  onPhase?.("preparing");

  const compactList = buildCompactList(capabilities, {
    capabilityIds: request.capabilityIds,
  });

  if (compactList.length > MAX_ORGANIZE_ITEMS) {
    throw new Error(
      `Organize: слишком много capabilities (${compactList.length}). Лимит: ${MAX_ORGANIZE_ITEMS}. Используйте фильтр capabilityIds.`,
    );
  }

  if (compactList.length === 0) {
    throw new Error("Organize: пустой каталог capabilities");
  }

  const projectHint =
    request.projectHint ?? (await readProjectHint(request.workspace));

  if (!request.force && !dryRun) {
    const cached = await loadOrganizeCache(hubDir);
    if (cached && cached.capabilityCount === compactList.length) {
      onPhase?.("cached");
      return cached.result;
    }
  }

  if (dryRun) {
    return {
      dryRun: true,
      compactList,
      projectHint,
      capabilityCount: compactList.length,
    };
  }

  const ai = normalizeAiConfig(config.ai);
  const { provider, settings } = resolveActiveProviderSettings(ai);

  const userPrompt = buildOrganizeUserPrompt(compactList, {
    projectHint,
    workspace: request.workspace,
    locale: request.locale ?? config.locale,
  });

  onPhase?.("ai");

  const raw = await chatCompletion({
    provider,
    settings,
    messages: [
      { role: "system", content: ORGANIZE_SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.2,
    maxTokens: 16384,
    jsonMode: true,
  });

  const validIds = new Set(compactList.map((c) => c.id));
  const parsed = parseOrganizeResponse(raw, validIds, { compactList });

  const result: OrganizeResult = {
    ...parsed,
    generatedAt: new Date().toISOString(),
    workspace: request.workspace,
    dryRun: false,
  };

  onPhase?.("saving");

  await saveOrganizeCache(result, compactList.length, hubDir);
  return result;
}
