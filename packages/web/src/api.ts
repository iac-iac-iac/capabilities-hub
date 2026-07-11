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
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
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

export function batchTranslate(options?: {
  force?: boolean;
  kind?: CapabilityKind;
  dryRun?: boolean;
}): Promise<BatchTranslateResult> {
  return request("/api/translate/batch", {
    method: "POST",
    body: JSON.stringify(options ?? {}),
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

async function consumeSse(
  response: Response,
  onEvent: (event: BatchProgressEvent) => void,
): Promise<void> {
  if (!response.body) throw new Error("Empty response body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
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
        const parsed = JSON.parse(data) as Record<string, unknown>;
        onEvent({ type: eventType as BatchProgressEvent["type"], ...parsed });
      }
    }
  }
}

export async function batchTranslateStream(
  options: { force?: boolean; kind?: CapabilityKind } | undefined,
  onEvent: (event: BatchProgressEvent) => void,
): Promise<BatchTranslateResult> {
  const res = await fetch("/api/translate/batch/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options ?? {}),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `HTTP ${res.status}`);
  }

  let result: BatchTranslateResult | undefined;
  let streamError: string | undefined;

  await consumeSse(res, (ev) => {
    onEvent(ev);
    if (ev.type === "done" && ev.result) result = ev.result;
    if (ev.type === "error") streamError = ev.error ?? "Batch translate failed";
  });

  if (streamError) throw new Error(streamError);
  if (!result) throw new Error("Нет результата batch translate");
  return result;
}
