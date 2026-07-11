import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ScanPaths } from "./types.js";

export function getDefaultScanPaths(workspace?: string): ScanPaths {
  const home = homedir();
  const paths: ScanPaths = {
    mcpJson: join(home, ".cursor", "mcp.json"),
    cursorSkills: join(home, ".cursor", "skills"),
    agentsSkills: join(home, ".agents", "skills"),
    claudeSkills: join(home, ".claude", "skills"),
    builtinSkills: join(home, ".cursor", "skills-cursor"),
    cursorRules: join(home, ".cursor", "rules"),
  };

  if (workspace) {
    paths.projectSkills = join(workspace, ".cursor", "skills");
    paths.projectRules = join(workspace, ".cursor", "rules");
  }

  return paths;
}

export function getFixtureScanPaths(fixturesRoot: string): ScanPaths {
  return {
    mcpJson: join(fixturesRoot, "mcp.json"),
    cursorSkills: join(fixturesRoot, "cursor", "skills"),
    agentsSkills: join(fixturesRoot, "agents", "skills"),
    claudeSkills: join(fixturesRoot, "claude", "skills"),
    builtinSkills: join(fixturesRoot, "skills-cursor"),
    cursorRules: join(fixturesRoot, "cursor", "rules"),
  };
}

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

export function stableId(kind: string, key: string): string {
  return createHash("sha256").update(`${kind}:${key}`).digest("hex").slice(0, 12);
}

export function maskSecret(value: string): string {
  if (value.length <= 6) return "***";
  const prefix = value.slice(0, 3);
  return `${prefix}***`;
}

export function detectSecretPrefix(value: string): string {
  if (value.startsWith("fc-")) return "fc-***";
  if (value.startsWith("sk-")) return "sk-***";
  if (value.startsWith("pk-")) return "pk-***";
  return maskSecret(value);
}
