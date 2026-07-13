import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { ScanResult } from "@capabilities-hub/scanner";
import {
  detectScanSource,
  getOrScan,
  loadCache,
} from "./cache.js";

function mockScanResult(skillsPath: string): ScanResult {
  return {
    summary: {
      scannedAt: new Date().toISOString(),
      totalCapabilities: 1,
      byKind: { skill: 1, "mcp-server": 0, rule: 0, "builtin-skill": 0 },
      duplicateGroups: 0,
      collisionGroups: 0,
      paths: {
        mcpJson: "/x/mcp.json",
        cursorSkills: skillsPath,
        agentsSkills: "/x/agents",
        claudeSkills: "/x/claude",
        builtinSkills: "/x/builtin",
        cursorRules: "/x/rules",
      },
    },
    capabilities: [],
    rawSkills: [],
    duplicates: [],
  };
}

describe("detectScanSource", () => {
  it("detects fixtures from cursor skills path", () => {
    assert.equal(
      detectScanSource(
        mockScanResult("C:\\repo\\fixtures\\cursor\\skills").summary,
      ),
      "fixtures",
    );
    assert.equal(
      detectScanSource(
        mockScanResult("C:\\Users\\me\\.cursor\\skills").summary,
      ),
      "live",
    );
  });
});

describe("getOrScan fixture isolation", () => {
  it("does not persist fixture scans to index.cache.json", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-cache-"));
    let calls = 0;

    await getOrScan(
      async () => {
        calls++;
        return mockScanResult(join(hubDir, "fixtures", "cursor", "skills"));
      },
      hubDir,
      true,
      { fixtures: true, persist: false },
    );

    assert.equal(calls, 1);
    assert.equal(await loadCache(hubDir), null);
  });

  it("invalidates fixture cache when loading live scan", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-cache-"));
    const cachePath = join(hubDir, "index.cache.json");
    await writeFile(
      cachePath,
      JSON.stringify({
        version: 1,
        scannedAt: new Date().toISOString(),
        scanSource: "fixtures",
        summary: mockScanResult("C:\\repo\\fixtures\\cursor\\skills").summary,
        capabilities: [],
        duplicates: [],
      }),
      "utf-8",
    );

    let calls = 0;
    const live = await getOrScan(
      async () => {
        calls++;
        return mockScanResult("C:\\Users\\me\\.cursor\\skills");
      },
      hubDir,
      false,
      { fixtures: false },
    );

    assert.equal(calls, 1);
    assert.equal(live.scanSource, "live");
    const persisted = JSON.parse(await readFile(cachePath, "utf-8")) as {
      scanSource: string;
    };
    assert.equal(persisted.scanSource, "live");
  });

  it("remerges overlay.json onto cached capabilities on load", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-cache-overlay-"));
    const cachePath = join(hubDir, "index.cache.json");
    const overlayPath = join(hubDir, "overlay.json");
    const capId = "cap-overlay-1";

    await writeFile(
      cachePath,
      JSON.stringify({
        version: 1,
        scannedAt: new Date().toISOString(),
        scanSource: "live",
        summary: mockScanResult("C:\\Users\\me\\.cursor\\skills").summary,
        capabilities: [
          {
            id: capId,
            kind: "skill",
            name: "demo",
            canonicalKey: "demo",
            sources: [],
            primarySource: {
              path: "/x",
              root: "cursor",
              writable: true,
              lastModified: new Date().toISOString(),
              contentHash: "abc",
            },
            description: "d",
            bodyPreview: "",
            frontmatter: {},
            overlay: { tags: [] },
          },
        ],
        duplicates: [],
      }),
      "utf-8",
    );
    await writeFile(
      overlayPath,
      JSON.stringify({
        version: 1,
        capabilities: {
          [capId]: { tags: ["firecrawl", "web"] },
        },
      }),
      "utf-8",
    );

    let calls = 0;
    const loaded = await getOrScan(
      async () => {
        calls++;
        return mockScanResult("C:\\Users\\me\\.cursor\\skills");
      },
      hubDir,
      false,
      { fixtures: false },
    );

    assert.equal(calls, 0);
    assert.deepEqual(loaded.capabilities[0]?.overlay.tags, [
      "firecrawl",
      "web",
    ]);
  });
});
