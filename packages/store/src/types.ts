import type { Capability, ScanResult } from "@capabilities-hub/scanner";

import type { AiConfig } from "./ai-providers.js";

export type CustomDescriptionSource = "manual" | "ai" | "ai-edited";

export interface CapabilityOverlay {
  customDescription?: string;
  customDescriptionSource?: CustomDescriptionSource;
  customDescriptionGeneratedAt?: string;
  whenToUse?: string;
  promptTemplate?: string;
  tags: string[];
  markedUnused?: boolean;
}

export interface OverlayFile {
  version: 1;
  capabilities: Record<string, CapabilityOverlay>;
}

export interface HubConfig {
  version: 1;
  locale: "ru" | "en";
  workspace?: string;
  ai?: AiConfig & {
    /** @deprecated use providers[provider].apiKey */
    apiKey?: string;
    /** @deprecated use providers[provider].model */
    model?: string;
  };
}

export interface CachedIndex {
  version: 1;
  scannedAt: string;
  summary: ScanResult["summary"];
  capabilities: EnrichedCapability[];
  duplicates: ScanResult["duplicates"];
  /** Present on caches written after v2.0.1; inferred from paths when missing. */
  scanSource?: "fixtures" | "live";
}

export interface EnrichedCapability extends Capability {
  overlay: CapabilityOverlay;
}

export interface DescriptionUpdateResult {
  filePath: string;
  previous: string;
  next: string;
  backupPath?: string;
  dryRun: boolean;
}

export interface OrganizeRequest {
  workspace?: string;
  projectHint?: string;
  capabilityIds?: string[];
  locale?: "ru" | "en";
  force?: boolean;
}

export interface OrganizeGroup {
  label: string;
  tag: string;
  capabilityIds: string[];
  description?: string;
}

export interface TagSuggestion {
  id: string;
  name: string;
  suggestedTags: string[];
  confidence: "high" | "medium" | "low";
}

export interface RouterCandidate {
  id: string;
  name: string;
  reason: string;
}

export type CleanupAction =
  | "review_unused"
  | "resolve_duplicate"
  | "fix_description"
  | "resolve_collision";

export interface CleanupCandidate {
  id: string;
  name: string;
  reason: string;
  action: CleanupAction;
}

export interface OrganizeResult {
  generatedAt: string;
  workspace?: string;
  summaryRu: string;
  summaryEn: string;
  groups: OrganizeGroup[];
  tagSuggestions: TagSuggestion[];
  routerCandidates: RouterCandidate[];
  cleanupCandidates: CleanupCandidate[];
  dryRun?: boolean;
}

export interface OrganizeCacheFile {
  version: 1;
  result: OrganizeResult;
  capabilityCount: number;
}

export interface CompactCapability {
  id: string;
  kind: Capability["kind"];
  name: string;
  description?: string;
  whenToUse?: string;
  tags: string[];
  dedup?: {
    isDuplicate: boolean;
    duplicateCount: number;
    collision: boolean;
  };
  markedUnused?: boolean;
}

export interface OrganizeDryRunPreview {
  dryRun: true;
  compactList: CompactCapability[];
  projectHint?: string;
  capabilityCount: number;
}

export type OrganizeCatalogOutput = OrganizeResult | OrganizeDryRunPreview;

export interface ApplyTagSuggestionItem {
  id: string;
  tags: string[];
}

export interface ApplyTagSuggestionsRequest {
  items: ApplyTagSuggestionItem[];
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

export type RouterGenerateMode = "ai-full" | "ai-selection" | "template";

export interface RouterGenerateRequest {
  workspace: string;
  capabilityIds?: string[];
  profileId?: string;
  userNotes?: string;
  mode: RouterGenerateMode;
  dryRun?: boolean;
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

export interface RouterGenerateResult {
  routerName: string;
  filePath: string;
  description: string;
  includedSkills: RouterSkillEntry[];
  includedMcp: RouterMcpEntry[];
  excludedPatterns: string[];
  content: string;
  previous?: string;
  dryRun: boolean;
}

export interface RouterExportResult extends RouterGenerateResult {
  backupPath?: string;
  written: boolean;
}

export interface RouterAiPayload {
  description: string;
  whenToUse: string;
  includedSkills: Array<{ name: string; reason: string }>;
  includedMcp: Array<{ name: string; reason: string }>;
  excludedPatterns: string[];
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

export interface ProfilesFile {
  version: 1;
  profiles: CapabilityProfile[];
}

export interface CreateProfileInput {
  id?: string;
  label: string;
  capabilityIds: string[];
  tag?: string;
  description?: string;
}

export interface UpdateProfileInput {
  label?: string;
  capabilityIds?: string[];
  tag?: string;
  description?: string;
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
  organizeAction?: CleanupAction;
}

export interface AuditResult {
  generatedAt: string;
  counts: Record<AuditSeverity, number>;
  countsByRule: Partial<Record<AuditRuleId, number>>;
  findings: AuditFinding[];
  organizeGeneratedAt?: string;
}
