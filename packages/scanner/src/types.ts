export type CapabilityKind =
  | "skill"
  | "mcp-server"
  | "rule"
  | "builtin-skill";

export type SourceRoot =
  | "cursor"
  | "agents"
  | "claude"
  | "skills-cursor"
  | "project"
  | "fixture";

export interface SourceRef {
  path: string;
  root: SourceRoot;
  writable: boolean;
  lastModified: string;
  contentHash: string;
}

export interface DedupInfo {
  isDuplicate: boolean;
  duplicateCount: number;
  collision: boolean;
}

export interface McpInfo {
  transport: "stdio" | "sse" | "http";
  command?: string;
  args?: string[];
  url?: string;
  envKeys: string[];
  envMasked: Record<string, string>;
  description?: string;
}

export interface RuleInfo {
  alwaysApply?: boolean;
  globs?: string[];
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
  frontmatter?: Record<string, unknown>;
  dedup?: DedupInfo;
  mcp?: McpInfo;
  rule?: RuleInfo;
}

export interface ScanPaths {
  mcpJson: string;
  cursorSkills: string;
  agentsSkills: string;
  claudeSkills: string;
  builtinSkills: string;
  cursorRules: string;
  projectSkills?: string;
  projectRules?: string;
}

export interface ScanOptions {
  paths?: Partial<ScanPaths>;
  workspace?: string;
  fixtures?: boolean;
}

export interface ScanSummary {
  scannedAt: string;
  totalCapabilities: number;
  byKind: Record<CapabilityKind, number>;
  duplicateGroups: number;
  collisionGroups: number;
  paths: ScanPaths;
}

export interface ScanResult {
  summary: ScanSummary;
  capabilities: Capability[];
  rawSkills: Capability[];
  duplicates: DuplicateReport[];
}

export interface DuplicateReport {
  name: string;
  duplicateCount: number;
  collision: boolean;
  sources: Array<{ root: SourceRoot; path: string; contentHash: string }>;
}
