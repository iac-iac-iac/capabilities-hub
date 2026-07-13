import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadOrganizeCache, saveOrganizeCache } from "./organize-cache.js";
import { getOrganizeCachePath } from "./paths.js";
import type { OrganizeResult } from "./types.js";

const sampleResult: OrganizeResult = {
  generatedAt: "2026-01-01T00:00:00.000Z",
  summaryRu: "Сводка",
  summaryEn: "Summary",
  groups: [],
  tagSuggestions: [],
  routerCandidates: [],
  cleanupCandidates: [],
};

describe("organize-cache", () => {
  it("save/load roundtrip", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-organize-cache-"));

    await saveOrganizeCache(sampleResult, 42, hubDir);
    const loaded = await loadOrganizeCache(hubDir);

    assert.ok(loaded);
    assert.equal(loaded.version, 1);
    assert.equal(loaded.capabilityCount, 42);
    assert.deepEqual(loaded.result, sampleResult);
  });

  it("returns null for invalid version", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-organize-cache-"));
    await writeFile(
      getOrganizeCachePath(hubDir),
      JSON.stringify({ version: 2, result: sampleResult, capabilityCount: 1 }),
      "utf-8",
    );

    const loaded = await loadOrganizeCache(hubDir);
    assert.equal(loaded, null);
  });

  it("returns null when cache file is missing", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-organize-cache-"));
    const loaded = await loadOrganizeCache(hubDir);
    assert.equal(loaded, null);
  });
});
