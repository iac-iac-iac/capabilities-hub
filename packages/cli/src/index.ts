#!/usr/bin/env node
import { scan, formatDuplicateReport } from "@capabilities-hub/scanner";
import { startServer } from "@capabilities-hub/server";
import {
  batchTranslate,
  getHubDir,
  getOrScan,
  loadConfig,
  type BatchTranslateProgress,
  type EnrichedCapability,
} from "@capabilities-hub/store";

function printHelp(): void {
  console.log(`capabilities-hub — local catalog of Skills, MCP and Rules

Usage:
  capabilities-hub scan [options]
  capabilities-hub ui [options]
  capabilities-hub translate [options]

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

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
