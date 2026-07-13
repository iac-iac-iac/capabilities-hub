export type CapabilityKind =
  | "skill"
  | "mcp-server"
  | "rule"
  | "builtin-skill";

export type AiProviderId =
  | "openai"
  | "openrouter"
  | "kie"
  | "cursor-sdk"
  | "anthropic"
  | "ollama";

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  description: string;
  requiresApiKey: boolean;
  defaultModel: string;
  defaultBaseUrl?: string;
  docsUrl: string;
  keyHint: string;
}

export interface AiProviderSettings {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export interface HubConfigPublic {
  version: number;
  locale: "ru" | "en";
  workspace?: string;
  ai?: {
    provider: AiProviderId;
    providers: Partial<Record<AiProviderId, AiProviderSettings>>;
  };
}

export interface CapabilityOverlay {
  customDescription?: string;
  customDescriptionSource?: "manual" | "ai" | "ai-edited";
  customDescriptionGeneratedAt?: string;
  whenToUse?: string;
  promptTemplate?: string;
  tags: string[];
  markedUnused?: boolean;
}

export interface SourceRef {
  path: string;
  root: string;
  writable: boolean;
  lastModified: string;
  contentHash: string;
}

export interface Capability {
  id: string;
  kind: CapabilityKind;
  name: string;
  canonicalKey: string;
  sources: SourceRef[];
  primarySource: SourceRef;
  description?: string;
  bodyPreview?: string;
  overlay: CapabilityOverlay;
  dedup?: {
    isDuplicate: boolean;
    duplicateCount: number;
    collision: boolean;
  };
  mcp?: {
    transport: string;
    command?: string;
    args?: string[];
    url?: string;
    envKeys: string[];
    envMasked: Record<string, string>;
    description?: string;
  };
  rule?: {
    alwaysApply?: boolean;
    globs?: string[];
  };
}

export interface ScanSummary {
  scannedAt: string;
  totalCapabilities: number;
  byKind: Record<CapabilityKind, number>;
  duplicateGroups: number;
  collisionGroups: number;
}

export interface CapabilitiesResponse {
  summary: ScanSummary;
  duplicates: Array<{
    name: string;
    duplicateCount: number;
    collision: boolean;
  }>;
  capabilities: Capability[];
}

export interface BatchTranslateResult {
  dryRun: boolean;
  total: number;
  eligible: number;
  translated: number;
  skipped: number;
  failed: Array<{ id: string; name: string; reason?: string }>;
  skippedItems: Array<{ id: string; name: string; reason?: string }>;
  translatedItems: Array<{ id: string; name: string; customDescription: string }>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body != null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(path, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function fetchProviders(): Promise<AiProviderMeta[]> {
  return request("/api/ai/providers");
}

export function fetchConfig(): Promise<HubConfigPublic> {
  return request("/api/config");
}

export function saveHubConfig(
  patch: Partial<HubConfigPublic>,
): Promise<HubConfigPublic> {
  return request("/api/config", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function fetchCapabilities(params: {
  kind?: string;
  q?: string;
  duplicates?: boolean;
  noRu?: boolean;
  tag?: string;
}): Promise<CapabilitiesResponse> {
  const search = new URLSearchParams();
  if (params.kind && params.kind !== "all") search.set("kind", params.kind);
  if (params.q) search.set("q", params.q);
  if (params.duplicates) search.set("duplicates", "true");
  if (params.noRu) search.set("noRu", "true");
  if (params.tag) search.set("tag", params.tag);
  const qs = search.toString();
  return request(`/api/capabilities${qs ? `?${qs}` : ""}`);
}

export function fetchTags(): Promise<{ tags: string[] }> {
  return request("/api/tags");
}

export function patchOverlay(
  id: string,
  patch: Partial<CapabilityOverlay>,
): Promise<Capability> {
  return request(`/api/capabilities/${id}/overlay`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function translateCapability(id: string): Promise<Capability> {
  return request(`/api/capabilities/${id}/translate`, { method: "POST" });
}

export interface DescriptionUpdateResult {
  filePath: string;
  previous: string;
  next: string;
  backupPath?: string;
  dryRun?: boolean;
}

export function updateDescription(
  id: string,
  description: string,
  dryRun = false,
): Promise<{ result: DescriptionUpdateResult; capability: Capability }> {
  const qs = dryRun ? "?dryRun=true" : "";
  return request(`/api/capabilities/${id}/description${qs}`, {
    method: "PATCH",
    body: JSON.stringify({ description }),
  });
}

export function rescan(): Promise<{ summary: ScanSummary; scannedAt: string }> {
  return request("/api/scan", { method: "POST" });
}

export function openInEditor(path: string): Promise<{ ok: boolean }> {
  return request("/api/open-file", {
    method: "POST",
    body: JSON.stringify({ path }),
  });
}

export interface BatchProgressEvent {
  type: "start" | "progress" | "done" | "error";
  current?: number;
  total?: number;
  name?: string;
  id?: string;
  status?: "translating" | "done" | "skipped" | "failed";
  translated?: number;
  failed?: number;
  result?: BatchTranslateResult;
  error?: string;
}

async function consumeSse<T extends { type: string }>(
  response: Response,
  onEvent: (event: T) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!response.body) throw new Error("Empty response body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("Aborted", "AbortError");
    }
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      if (!part.trim()) continue;
      let eventType = "message";
      let data = "";
      for (const line of part.split("\n")) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (data) {
        try {
          const parsed = JSON.parse(data) as Record<string, unknown>;
          onEvent({ type: eventType as BatchProgressEvent["type"], ...parsed });
        } catch {
          /* skip malformed SSE chunk */
        }
      }
    }
  }
}

export async function batchTranslateStream(
  options: { force?: boolean; kind?: CapabilityKind } | undefined,
  onEvent: (event: BatchProgressEvent) => void,
  signal?: AbortSignal,
): Promise<BatchTranslateResult> {
  const res = await fetch("/api/translate/batch/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options ?? {}),
    signal,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }

  let result: BatchTranslateResult | undefined;
  let streamError: string | undefined;

  await consumeSse(
    res,
    (ev) => {
      onEvent(ev);
      if (ev.type === "done" && ev.result) result = ev.result;
      if (ev.type === "error") streamError = ev.error ?? "Batch translate failed";
    },
    signal,
  );

  if (streamError) throw new Error(streamError);
  if (!result) throw new Error("No batch translate result");
  return result;
}

export interface TagSuggestion {
  id: string;
  name: string;
  suggestedTags: string[];
  confidence: "high" | "medium" | "low";
}

export interface OrganizeResult {
  generatedAt: string;
  workspace?: string;
  summaryRu: string;
  summaryEn: string;
  groups: Array<{
    label: string;
    tag: string;
    capabilityIds: string[];
    description?: string;
  }>;
  tagSuggestions: TagSuggestion[];
  routerCandidates: Array<{ id: string; name: string; reason: string }>;
  cleanupCandidates: Array<{
    id: string;
    name: string;
    reason: string;
    action: string;
  }>;
  dryRun?: boolean;
}

export interface OrganizeCacheFile {
  version: 1;
  result: OrganizeResult;
  capabilityCount: number;
}

export interface ApplyTagSuggestionItem {
  id: string;
  tags: string[];
}

export interface ApplyTagSuggestionsResult {
  applied: number;
  skipped: number;
  items: Array<{
    id: string;
    tags: string[];
    added: string[];
  }>;
}

export function fetchOrganizeCache(): Promise<{ cache: OrganizeCacheFile | null }> {
  return request("/api/ai/organize/cache");
}

export interface OrganizeProgressEvent {
  type: "start" | "progress" | "done" | "error";
  capabilityCount?: number;
  phase?: "preparing" | "ai" | "saving" | "cached";
  result?: OrganizeResult;
  error?: string;
  status?: number;
}

export async function organizeCatalogStream(
  options: {
    force?: boolean;
    workspace?: string;
    projectHint?: string;
    locale?: "ru" | "en";
  } | undefined,
  onEvent: (event: OrganizeProgressEvent) => void,
  signal?: AbortSignal,
): Promise<OrganizeResult> {
  const res = await fetch("/api/ai/organize/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options ?? {}),
    signal,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }

  let result: OrganizeResult | undefined;
  let streamError: string | undefined;

  await consumeSse<OrganizeProgressEvent>(
    res,
    (ev) => {
      onEvent(ev);
      if (ev.type === "done" && ev.result) result = ev.result;
      if (ev.type === "error") streamError = ev.error ?? "Organize failed";
    },
    signal,
  );

  if (streamError) throw new Error(streamError);
  if (!result) throw new Error("No organize result");
  return result;
}

export function applyOrganizeTags(
  items: ApplyTagSuggestionItem[],
): Promise<ApplyTagSuggestionsResult> {
  return request("/api/ai/organize/apply-tags", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export type RouterGenerateMode = "ai-full" | "ai-selection" | "template";

export interface RouterGenerateRequest {
  workspace: string;
  capabilityIds?: string[];
  profileId?: string;
  userNotes?: string;
  mode: RouterGenerateMode;
}

export interface RouterSkillEntry {
  name: string;
  path: string;
  reason: string;
}

export interface RouterMcpEntry {
  name: string;
  reason: string;
}

export interface RouterExportResult {
  routerName: string;
  filePath: string;
  description: string;
  includedSkills: RouterSkillEntry[];
  includedMcp: RouterMcpEntry[];
  excludedPatterns: string[];
  content: string;
  previous?: string;
  dryRun: boolean;
  backupPath?: string;
  written: boolean;
}

export function previewRouter(
  body: RouterGenerateRequest,
): Promise<RouterExportResult> {
  return request("/api/ai/router/preview", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function exportRouter(
  body: RouterGenerateRequest,
): Promise<RouterExportResult> {
  return request("/api/ai/router/export", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export interface CapabilityProfile {
  id: string;
  label: string;
  capabilityIds: string[];
  tag?: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProfileInput {
  id?: string;
  label: string;
  capabilityIds: string[];
  tag?: string;
  description?: string;
}

export function fetchProfiles(): Promise<{ profiles: CapabilityProfile[] }> {
  return request("/api/profiles");
}

export function createProfile(
  body: CreateProfileInput,
): Promise<CapabilityProfile> {
  return request("/api/profiles", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type AuditSeverity = "error" | "warning" | "info";

export type AuditRuleId =
  | "collision"
  | "duplicate"
  | "missing_ru"
  | "missing_en"
  | "missing_when_to_use"
  | "marked_unused"
  | "organize_hint";

export interface AuditFinding {
  id: string;
  ruleId: AuditRuleId;
  severity: AuditSeverity;
  capabilityId: string;
  capabilityName: string;
  message: string;
  filePath?: string;
  writable?: boolean;
  source: "rule" | "organize";
  organizeAction?: string;
}

export interface AuditResult {
  generatedAt: string;
  counts: Record<AuditSeverity, number>;
  countsByRule: Partial<Record<AuditRuleId, number>>;
  findings: AuditFinding[];
  organizeGeneratedAt?: string;
}

export function fetchAudit(): Promise<AuditResult> {
  return request("/api/audit");
}
