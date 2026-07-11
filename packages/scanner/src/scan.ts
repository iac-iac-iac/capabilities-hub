import { access } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dedupeSkills } from "./dedupe.js";
import { scanMcpJson } from "./parse-mcp.js";
import { scanRulesDir, scanSkillsDir } from "./parse-files.js";
import { getDefaultScanPaths, getFixtureScanPaths, stableId } from "./paths.js";
import type {
  Capability,
  CapabilityKind,
  ScanOptions,
  ScanResult,
  ScanSummary,
} from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..", "..", "..");
const FIXTURES_ROOT = join(REPO_ROOT, "fixtures");

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function scan(options: ScanOptions = {}): Promise<ScanResult> {
  const paths = options.fixtures
    ? getFixtureScanPaths(FIXTURES_ROOT)
    : { ...getDefaultScanPaths(options.workspace), ...options.paths };

  const allRawSkills = [];

  const skillDirs: Array<{
    dir: string;
    root: "cursor" | "agents" | "claude" | "skills-cursor" | "project" | "fixture";
    writable: boolean;
  }> = [
    { dir: paths.cursorSkills, root: "cursor", writable: true },
    { dir: paths.agentsSkills, root: "agents", writable: false },
    { dir: paths.claudeSkills, root: "claude", writable: false },
    { dir: paths.builtinSkills, root: "skills-cursor", writable: false },
  ];

  if (paths.projectSkills) {
    skillDirs.push({
      dir: paths.projectSkills,
      root: "project",
      writable: true,
    });
  }

  if (options.fixtures) {
    for (const entry of skillDirs) {
      entry.root = "fixture";
    }
  }

  for (const { dir, root, writable } of skillDirs) {
    if (await pathExists(dir)) {
      const skills = await scanSkillsDir(dir, root, writable);
      allRawSkills.push(...skills);
    }
  }

  const { capabilities: dedupedSkills, duplicates } = dedupeSkills(allRawSkills);

  const mcpServers: Capability[] = [];
  if (await pathExists(paths.mcpJson)) {
    const parsed = await scanMcpJson(
      paths.mcpJson,
      options.fixtures ? "fixture" : "cursor",
    );
    for (const server of parsed) {
      mcpServers.push({
        id: stableId("mcp-server", server.id),
        kind: "mcp-server",
        name: server.name,
        canonicalKey: server.id,
        sources: [server.source],
        primarySource: server.source,
        description: server.description,
        mcp: server.mcp,
      });
    }
  }

  const rules: Capability[] = [];
  const rulesRoot = options.fixtures ? "fixture" : "cursor";
  if (await pathExists(paths.cursorRules)) {
    const parsedRules = await scanRulesDir(
      paths.cursorRules,
      rulesRoot,
      !options.fixtures,
    );
    for (const rule of parsedRules) {
      const alwaysApply =
        typeof rule.frontmatter.alwaysApply === "boolean"
          ? rule.frontmatter.alwaysApply
          : undefined;
      const globs = Array.isArray(rule.frontmatter.globs)
        ? (rule.frontmatter.globs as string[])
        : undefined;

      rules.push({
        id: stableId("rule", rule.name),
        kind: "rule",
        name: rule.name,
        canonicalKey: rule.name,
        sources: [rule.source],
        primarySource: rule.source,
        description: rule.description,
        bodyPreview: rule.bodyPreview,
        frontmatter: rule.frontmatter,
        rule: { alwaysApply, globs },
      });
    }
  }

  if (paths.projectRules && (await pathExists(paths.projectRules))) {
    const parsedRules = await scanRulesDir(
      paths.projectRules,
      "project",
      true,
    );
    for (const rule of parsedRules) {
      rules.push({
        id: stableId("rule", `project:${rule.name}`),
        kind: "rule",
        name: rule.name,
        canonicalKey: rule.name,
        sources: [rule.source],
        primarySource: rule.source,
        description: rule.description,
        bodyPreview: rule.bodyPreview,
        frontmatter: rule.frontmatter,
        rule: {
          alwaysApply:
            typeof rule.frontmatter.alwaysApply === "boolean"
              ? rule.frontmatter.alwaysApply
              : undefined,
          globs: Array.isArray(rule.frontmatter.globs)
            ? (rule.frontmatter.globs as string[])
            : undefined,
        },
      });
    }
  }

  const capabilities = [...dedupedSkills, ...mcpServers, ...rules].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const byKind: Record<CapabilityKind, number> = {
    skill: 0,
    "mcp-server": 0,
    rule: 0,
    "builtin-skill": 0,
  };
  for (const cap of capabilities) {
    byKind[cap.kind]++;
  }

  const summary: ScanSummary = {
    scannedAt: new Date().toISOString(),
    totalCapabilities: capabilities.length,
    byKind,
    duplicateGroups: duplicates.length,
    collisionGroups: duplicates.filter((d) => d.collision).length,
    paths,
  };

  return {
    summary,
    capabilities,
    rawSkills: allRawSkills.map((s) => ({
      id: stableId("skill", s.source.path),
      kind: s.source.root === "skills-cursor" ? "builtin-skill" : "skill",
      name: s.name,
      canonicalKey: s.name,
      sources: [s.source],
      primarySource: s.source,
      description: s.description,
      bodyPreview: s.bodyPreview,
      frontmatter: s.frontmatter,
    })),
    duplicates,
  };
}

export function formatDuplicateReport(result: ScanResult): string {
  const lines: string[] = [];
  const { summary, duplicates } = result;

  lines.push("=== Capabilities Hub — Duplicate Report ===");
  lines.push(`Scanned: ${summary.scannedAt}`);
  lines.push(`Total capabilities: ${summary.totalCapabilities}`);
  lines.push(
    `Skills: ${summary.byKind.skill} | Built-in: ${summary.byKind["builtin-skill"]} | MCP: ${summary.byKind["mcp-server"]} | Rules: ${summary.byKind.rule}`,
  );
  lines.push(`Duplicate groups: ${summary.duplicateGroups}`);
  lines.push(`Name collisions (different content): ${summary.collisionGroups}`);
  lines.push("");

  if (duplicates.length === 0) {
    lines.push("No duplicate skills found.");
    return lines.join("\n");
  }

  for (const dup of duplicates) {
    const flag = dup.collision ? " [COLLISION]" : "";
    lines.push(`${dup.name} — ${dup.duplicateCount} copies${flag}`);
    for (const src of dup.sources) {
      lines.push(`  [${src.root}] ${src.path} (${src.contentHash})`);
    }
    lines.push("");
  }

  return lines.join("\n");
}
