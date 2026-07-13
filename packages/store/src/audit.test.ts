import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runAudit } from "./audit.js";
import type { EnrichedCapability, OrganizeCacheFile } from "./types.js";

function mockCapability(
  partial: Partial<EnrichedCapability> &
    Pick<EnrichedCapability, "id" | "name" | "kind">,
): EnrichedCapability {
  return {
    canonicalKey: partial.name,
    sources: [],
    primarySource: {
      path: partial.primarySource?.path ?? `/mock/${partial.name}/SKILL.md`,
      root: "cursor",
      writable: true,
      lastModified: new Date().toISOString(),
      contentHash: "abc",
    },
    overlay: { tags: [] },
    ...partial,
  };
}

const collisionCap = mockCapability({
  id: "cap-collision",
  name: "dup-skill",
  kind: "skill",
  description: "EN desc",
  dedup: { isDuplicate: true, duplicateCount: 2, collision: true },
  overlay: { tags: [], customDescription: "RU" },
});

const duplicateCap = mockCapability({
  id: "cap-duplicate",
  name: "dup-only",
  kind: "skill",
  description: "EN",
  dedup: { isDuplicate: true, duplicateCount: 2, collision: false },
  overlay: { tags: [], customDescription: "RU" },
});

const missingRuCap = mockCapability({
  id: "cap-no-ru",
  name: "no-ru-skill",
  kind: "skill",
  description: "EN",
});

const markedUnusedCap = mockCapability({
  id: "cap-unused",
  name: "unused-skill",
  kind: "skill",
  description: "EN",
  overlay: { tags: [], customDescription: "RU", markedUnused: true },
});

describe("runAudit", () => {
  it("detects collision, duplicate, missing_ru, marked_unused", () => {
    const result = runAudit({
      capabilities: [
        collisionCap,
        duplicateCap,
        missingRuCap,
        markedUnusedCap,
      ],
    });

    assert.ok(result.findings.some((f) => f.ruleId === "collision"));
    assert.ok(result.findings.some((f) => f.ruleId === "duplicate"));
    assert.ok(result.findings.some((f) => f.ruleId === "missing_ru"));
    assert.ok(result.findings.some((f) => f.ruleId === "marked_unused"));
    assert.equal(result.counts.error, 1);
    assert.ok(result.counts.warning >= 2);
  });

  it("merges organize hints when not covered by rules", () => {
    const organizeCache: OrganizeCacheFile = {
      version: 1,
      capabilityCount: 1,
      result: {
        generatedAt: "2026-01-01T00:00:00.000Z",
        summaryRu: "",
        summaryEn: "",
        groups: [],
        tagSuggestions: [],
        routerCandidates: [],
        cleanupCandidates: [
          {
            id: "cap-organize-only",
            name: "organize-only",
            reason: "AI suggests review",
            action: "review_unused",
          },
        ],
      },
    };

    const cap = mockCapability({
      id: "cap-organize-only",
      name: "organize-only",
      kind: "skill",
      description: "EN",
      overlay: { tags: [], customDescription: "RU" },
    });

    const result = runAudit({
      capabilities: [cap],
      organizeCache,
    });

    const hint = result.findings.find((f) => f.source === "organize");
    assert.ok(hint);
    assert.equal(hint.ruleId, "organize_hint");
    assert.equal(hint.message, "AI suggests review");
    assert.equal(result.organizeGeneratedAt, organizeCache.result.generatedAt);
  });

  it("skips organize hint when rule already covers action", () => {
    const organizeCache: OrganizeCacheFile = {
      version: 1,
      capabilityCount: 1,
      result: {
        generatedAt: "2026-01-01T00:00:00.000Z",
        summaryRu: "",
        summaryEn: "",
        groups: [],
        tagSuggestions: [],
        routerCandidates: [],
        cleanupCandidates: [
          {
            id: "cap-unused",
            name: "unused-skill",
            reason: "Organize duplicate hint",
            action: "review_unused",
          },
        ],
      },
    };

    const result = runAudit({
      capabilities: [markedUnusedCap],
      organizeCache,
    });

    assert.equal(
      result.findings.filter((f) => f.source === "organize").length,
      0,
    );
    assert.ok(result.findings.some((f) => f.ruleId === "marked_unused"));
  });
});
