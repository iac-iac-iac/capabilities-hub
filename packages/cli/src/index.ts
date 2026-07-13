#!/usr/bin/env node
import { scan, formatDuplicateReport } from "@capabilities-hub/scanner";
import { startServer } from "@capabilities-hub/server";
import {
  batchTranslate,
  exportRouter,
  getHubDir,
  getOrScan,
  loadConfig,
  organizeCatalog,
  parseOrganizeResponse,
  previewRouter,
  runAudit,
  formatAuditSummary,
  loadOrganizeCache,
  type BatchTranslateProgress,
  type EnrichedCapability,
  type RouterGenerateMode,
} from "@capabilities-hub/store";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __cliDir = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__cliDir, "..", "..", "..");
const ORGANIZE_FIXTURE = join(
  REPO_ROOT,
  "fixtures",
  "organize",
  "sample-ai-response.txt",
);

function printHelp(): void {
  console.log(`capabilities-hub — local catalog of Skills, MCP and Rules

Usage:
  capabilities-hub scan [options]
  capabilities-hub ui [options]
  capabilities-hub translate [options]
  capabilities-hub organize [options]
  capabilities-hub export-router [options]
  capabilities-hub audit [options]

Scan options:
  --report-duplicates   Print human-readable duplicate report
  --fixtures            Scan ./fixtures instead of real paths
  --json                Output full JSON (with --report-duplicates)
  --workspace <path>    Include project-level .cursor/skills and rules

UI options:
  --port <number>       Port (default 47200)
  --fixtures            Use fixture data paths
  --workspace <path>    Project workspace path

Translate options:
  --all-missing         Translate all without RU customDescription (default)
  --force               Retranslate even if RU exists
  --kind <kind>         Filter: skill | mcp-server | rule | builtin-skill
  --dry-run             Show plan without calling AI
  --fixtures            Use fixture paths

Organize options:
  --dry-run             Build compact list without calling AI
  --parse-fixture       Parse fixtures/organize/sample-ai-response.txt (no AI)
  --fixtures            Scan ./fixtures instead of real paths
  --workspace <path>    Workspace for project hint
  --force               Skip organize cache and call AI again

Without --dry-run: calls AI (API key required in Settings / config.json).

Export-router options:
  --dry-run             Preview router SKILL.md without writing
  --ai                  Use AI full-catalog mode (default: template)
  --template            Use template mode without AI
  --capability-ids <ids> Comma-separated capability ids (required for template)
  --user-notes <text>   Optional notes for router body
  --profile <id>        Saved capability profile id
  --fixtures            Scan ./fixtures instead of real paths
  --workspace <path>    Target project workspace

Audit options:
  --json                Output full JSON (default: human summary)
  --fixtures            Scan ./fixtures instead of real paths
  --workspace <path>    Project workspace path

  -h, --help            Show help
`);
}

async function runScan(args: string[]): Promise<void> {
  const reportDuplicates = args.includes("--report-duplicates");
  const fixtures = args.includes("--fixtures");
  const json = args.includes("--json") || !reportDuplicates;

  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;

  if (workspaceIdx >= 0 && !workspace) {
    console.error("--workspace requires a path");
    process.exit(1);
  }

  const result = await scan({ fixtures, workspace });

  if (reportDuplicates) {
    console.log(formatDuplicateReport(result));
    if (json) {
      console.log("\n--- JSON summary ---");
      console.log(JSON.stringify(result.summary, null, 2));
    }
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
}

async function runUi(args: string[]): Promise<void> {
  const fixtures = args.includes("--fixtures");
  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;
  const portIdx = args.indexOf("--port");
  const port = portIdx >= 0 ? Number(args[portIdx + 1]) : undefined;

  if (portIdx >= 0 && (!port || Number.isNaN(port))) {
    console.error("--port requires a number");
    process.exit(1);
  }

  if (port) {
    process.env.PORT = String(port);
  }

  const { port: listenPort } = await startServer({ fixtures, workspace });
  console.log(`Capabilities Hub UI: http://127.0.0.1:${listenPort}`);
}

async function runTranslate(args: string[]): Promise<void> {
  const fixtures = args.includes("--fixtures");
  const force = args.includes("--force");
  const dryRun = args.includes("--dry-run");
  const allMissing = args.includes("--all-missing") || !force;

  const kindIdx = args.indexOf("--kind");
  const kindRaw = kindIdx >= 0 ? args[kindIdx + 1] : undefined;
  const validKinds = ["skill", "mcp-server", "rule", "builtin-skill"] as const;
  const kind = validKinds.find((k) => k === kindRaw) as
    | EnrichedCapability["kind"]
    | undefined;

  if (kindIdx >= 0 && !kind) {
    console.error(`--kind must be one of: ${validKinds.join(", ")}`);
    process.exit(1);
  }

  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;

  const hubDir = getHubDir();
  const config = await loadConfig(hubDir);
  const cache = await getOrScan(
    () => scan({ fixtures, workspace }),
    hubDir,
    true,
    { fixtures, persist: !fixtures },
  );

  if (!allMissing && !force) {
    console.error("Use --all-missing or --force");
    process.exit(1);
  }

  const result = await batchTranslate({
    capabilities: cache.capabilities,
    config,
    hubDir,
    force,
    kind,
    dryRun,
    onProgress: ({ current, total, name, status }: BatchTranslateProgress) => {
      if (dryRun) return;
      const icon =
        status === "done" ? "✓" : status === "failed" ? "✗" : "…";
      console.log(`[${current}/${total}] ${icon} ${name}`);
    },
  });

  console.log("\n=== Batch Translate ===");
  console.log(`Eligible: ${result.eligible}`);
  console.log(`Translated: ${result.translated}`);
  console.log(`Skipped: ${result.skipped}`);
  console.log(`Failed: ${result.failed.length}`);
  if (dryRun) console.log("(dry-run — AI не вызывался)");

  if (result.failed.length > 0) {
    console.log("\nFailed:");
    for (const f of result.failed) {
      console.log(`  ${f.name}: ${f.reason}`);
    }
  }

  if (dryRun && result.translatedItems.length > 0) {
    console.log("\nWould translate:");
    for (const item of result.translatedItems) {
      console.log(`  - ${item.name}`);
    }
  }
}

async function runOrganize(args: string[]): Promise<void> {
  const fixtures = args.includes("--fixtures");
  const dryRun = args.includes("--dry-run");
  const parseFixture = args.includes("--parse-fixture");
  const force = args.includes("--force");

  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;

  if (workspaceIdx >= 0 && !workspace) {
    console.error("--workspace requires a path");
    process.exit(1);
  }

  const hubDir = getHubDir();
  const config = await loadConfig(hubDir);
  const cache = await getOrScan(
    () => scan({ fixtures, workspace: workspace ?? config.workspace }),
    hubDir,
    true,
    { fixtures, persist: !fixtures },
  );

  const requestWorkspace = workspace ?? config.workspace;

  if (parseFixture) {
    const raw = await readFile(ORGANIZE_FIXTURE, "utf-8");
    const validIds = new Set(cache.capabilities.map((c) => c.id));
    const parsed = parseOrganizeResponse(raw, validIds);
    const result = {
      ...parsed,
      generatedAt: new Date().toISOString(),
      workspace: requestWorkspace,
      dryRun: true,
    };
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const result = await organizeCatalog({
    capabilities: cache.capabilities,
    config,
    request: {
      workspace: requestWorkspace,
      locale: config.locale,
      force,
    },
    hubDir,
    dryRun,
  });

  console.log(JSON.stringify(result, null, 2));
}

function parseCapabilityIds(args: string[]): string[] | undefined {
  const idx = args.indexOf("--capability-ids");
  if (idx < 0) return undefined;
  const raw = args[idx + 1];
  if (!raw?.trim()) {
    console.error("--capability-ids requires a comma-separated list");
    process.exit(1);
  }
  return raw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

async function runExportRouter(args: string[]): Promise<void> {
  const dryRun = args.includes("--dry-run");
  const fixtures = args.includes("--fixtures");
  const useAi = args.includes("--ai");
  const useTemplate = args.includes("--template");

  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;

  if (workspaceIdx >= 0 && !workspace) {
    console.error("--workspace requires a path");
    process.exit(1);
  }

  const notesIdx = args.indexOf("--user-notes");
  const userNotes = notesIdx >= 0 ? args[notesIdx + 1] : undefined;
  if (notesIdx >= 0 && !userNotes) {
    console.error("--user-notes requires text");
    process.exit(1);
  }

  const profileIdx = args.indexOf("--profile");
  const profileId = profileIdx >= 0 ? args[profileIdx + 1] : undefined;
  if (profileIdx >= 0 && !profileId) {
    console.error("--profile requires an id");
    process.exit(1);
  }

  const capabilityIds = parseCapabilityIds(args);

  let mode: RouterGenerateMode;
  if (useAi && useTemplate) {
    console.error("Use only one of --ai or --template");
    process.exit(1);
  }
  if (useAi) {
    mode = "ai-full";
  } else if (useTemplate) {
    mode = "template";
  } else {
    mode = "template";
  }

  if (
    mode === "template" &&
    !profileId &&
    (!capabilityIds || capabilityIds.length === 0)
  ) {
    console.error(
      "Template mode requires --capability-ids, --profile, or --ai for full-catalog AI mode",
    );
    process.exit(1);
  }

  const hubDir = getHubDir();
  const config = await loadConfig(hubDir);
  const cache = await getOrScan(
    () => scan({ fixtures, workspace: workspace ?? config.workspace }),
    hubDir,
    true,
    { fixtures, persist: !fixtures },
  );

  const requestWorkspace = workspace ?? config.workspace;
  if (!requestWorkspace?.trim()) {
    console.error("Workspace is required (--workspace or config.json)");
    process.exit(1);
  }

  const request = {
    workspace: requestWorkspace,
    capabilityIds,
    profileId,
    userNotes,
    mode,
  };

  const options = {
    capabilities: cache.capabilities,
    config,
    hubDir,
    request,
  };

  const result = dryRun
    ? await previewRouter(options)
    : await exportRouter(options);

  console.log(JSON.stringify(result, null, 2));
}

async function runAuditCommand(args: string[]): Promise<void> {
  const json = args.includes("--json");
  const fixtures = args.includes("--fixtures");

  const workspaceIdx = args.indexOf("--workspace");
  const workspace =
    workspaceIdx >= 0 ? args[workspaceIdx + 1] : undefined;
  if (workspaceIdx >= 0 && !workspace) {
    console.error("--workspace requires a path");
    process.exit(1);
  }

  const hubDir = getHubDir();
  const config = await loadConfig(hubDir);
  const cache = await getOrScan(
    () => scan({ fixtures, workspace: workspace ?? config.workspace }),
    hubDir,
    true,
    { fixtures, persist: !fixtures },
  );
  const organizeCache = await loadOrganizeCache(hubDir);

  const result = runAudit({
    capabilities: cache.capabilities,
    organizeCache,
  });

  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatAuditSummary(result));
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "-h" || command === "--help") {
    printHelp();
    process.exit(command ? 0 : 1);
  }

  if (command === "scan") {
    await runScan(args.slice(1));
    return;
  }

  if (command === "ui") {
    await runUi(args.slice(1));
    return;
  }

  if (command === "translate") {
    await runTranslate(args.slice(1));
    return;
  }

  if (command === "organize") {
    await runOrganize(args.slice(1));
    return;
  }

  if (command === "export-router") {
    await runExportRouter(args.slice(1));
    return;
  }

  if (command === "audit") {
    await runAuditCommand(args.slice(1));
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
