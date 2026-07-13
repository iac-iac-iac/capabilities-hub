import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import {
  buildCompactList,
  enrichTagSuggestionsFromGroups,
  MAX_ORGANIZE_ITEMS,
  parseOrganizeResponse,
} from "./organize-catalog.js";
import type { EnrichedCapability } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_RESPONSE = join(
  __dirname,
  "..",
  "..",
  "..",
  "fixtures",
  "organize",
  "sample-ai-response.txt",
);

const TEST_SKILL_ID = "0425db22ad56";
const TEST_MCP_ID = "13f04ae92074";

function mockCapability(
  partial: Partial<EnrichedCapability> & Pick<EnrichedCapability, "id" | "name" | "kind">,
): EnrichedCapability {
  return {
    canonicalKey: partial.name,
    sources: [],
    primarySource: {
      path: "/mock/SKILL.md",
      root: "cursor",
      writable: true,
      lastModified: new Date().toISOString(),
      contentHash: "abc",
    },
    overlay: { tags: [] },
    ...partial,
  };
}

describe("buildCompactList", () => {
  it("truncates description to 200 chars", () => {
    const long = "x".repeat(300);
    const list = buildCompactList([
      mockCapability({
        id: "a",
        name: "test",
        kind: "skill",
        description: long,
      }),
    ]);
    assert.equal(list[0].description?.length, 200);
  });

  it("filters by capabilityIds", () => {
    const caps = [
      mockCapability({ id: "a", name: "a", kind: "skill" }),
      mockCapability({ id: "b", name: "b", kind: "skill" }),
    ];
    const list = buildCompactList(caps, { capabilityIds: ["b"] });
    assert.equal(list.length, 1);
    assert.equal(list[0].id, "b");
  });

  it("includes dedup and overlay fields", () => {
    const list = buildCompactList([
      mockCapability({
        id: "a",
        name: "dup",
        kind: "skill",
        dedup: { isDuplicate: true, duplicateCount: 3, collision: false },
        overlay: {
          tags: ["video"],
          whenToUse: "For video tasks",
          markedUnused: true,
        },
      }),
    ]);
    assert.equal(list[0].dedup?.duplicateCount, 3);
    assert.equal(list[0].whenToUse, "For video tasks");
    assert.deepEqual(list[0].tags, ["video"]);
    assert.equal(list[0].markedUnused, true);
  });
});

describe("parseOrganizeResponse", () => {
  const validIds = new Set([TEST_SKILL_ID, TEST_MCP_ID, "a1c41ab97cde", "e10b37b83604"]);

  it("parses fenced JSON from fixture file", async () => {
    const raw = await readFile(FIXTURE_RESPONSE, "utf-8");
    const result = parseOrganizeResponse(raw, validIds);
    assert.ok(result.summaryRu.length > 0);
    assert.ok(result.summaryEn.length > 0);
    assert.equal(result.groups.length, 1);
    assert.equal(result.groups[0].tag, "fixtures");
    assert.equal(result.tagSuggestions.length, 2);
    assert.equal(result.routerCandidates[0].id, TEST_SKILL_ID);
  });

  it("parses plain JSON", () => {
    const raw = JSON.stringify({
      summaryRu: "Сводка",
      summaryEn: "Summary",
      groups: [],
      tagSuggestions: [],
      routerCandidates: [],
      cleanupCandidates: [],
    });
    const result = parseOrganizeResponse(raw, validIds);
    assert.equal(result.summaryRu, "Сводка");
  });

  it("filters unknown capability ids", () => {
    const raw = JSON.stringify({
      summaryRu: "Сводка",
      summaryEn: "Summary",
      groups: [
        {
          label: "G",
          tag: "test",
          capabilityIds: [TEST_SKILL_ID, "unknown-id-xyz"],
        },
      ],
      tagSuggestions: [
        {
          id: "unknown-id-xyz",
          name: "bad",
          suggestedTags: ["x"],
          confidence: "low",
        },
      ],
      routerCandidates: [],
      cleanupCandidates: [],
    });
    const result = parseOrganizeResponse(raw, validIds);
    assert.deepEqual(result.groups[0].capabilityIds, [TEST_SKILL_ID]);
    assert.equal(result.tagSuggestions.length, 0);
  });

  it("throws on invalid JSON", () => {
    assert.throws(() => parseOrganizeResponse("not json", validIds), /распарсить/);
  });

  it("accepts single summary field", () => {
    const raw = JSON.stringify({
      summary: "Catalog overview for the user.",
      groups: [],
      tagSuggestions: [],
      routerCandidates: [],
      cleanupCandidates: [],
    });
    const result = parseOrganizeResponse(raw, validIds);
    assert.equal(result.summaryRu, "Catalog overview for the user.");
    assert.equal(result.summaryEn, "Catalog overview for the user.");
  });

  it("accepts nested result payload", () => {
    const raw = JSON.stringify({
      result: {
        summaryRu: "Сводка",
        summaryEn: "Summary",
        groups: [],
        tagSuggestions: [],
        routerCandidates: [],
        cleanupCandidates: [],
      },
    });
    const result = parseOrganizeResponse(raw, validIds);
    assert.equal(result.summaryRu, "Сводка");
  });

  it("builds fallback summary when groups exist without summaries", () => {
    const raw = JSON.stringify({
      groups: [
        {
          label: "Video",
          tag: "video",
          capabilityIds: [TEST_SKILL_ID],
        },
      ],
      tagSuggestions: [],
      routerCandidates: [],
      cleanupCandidates: [],
    });
    const result = parseOrganizeResponse(raw, validIds);
    assert.match(result.summaryRu, /Проанализировано/);
    assert.match(result.summaryEn, /Analyzed/);
  });

  it("enriches tag suggestions from groups for skills without AI tags", () => {
    const compactList = [
      {
        id: TEST_SKILL_ID,
        kind: "skill" as const,
        name: "fixture-skill-alpha",
        tags: [],
      },
      {
        id: TEST_MCP_ID,
        kind: "mcp-server" as const,
        name: "fixture-server",
        tags: [],
      },
    ];
    const raw = JSON.stringify({
      summaryRu: "Сводка",
      summaryEn: "Summary",
      groups: [
        {
          label: "Fixtures",
          tag: "fixtures",
          capabilityIds: [TEST_SKILL_ID],
        },
      ],
      tagSuggestions: [
        {
          id: TEST_MCP_ID,
          name: "fixture-server",
          suggestedTags: ["mcp"],
          confidence: "high",
        },
      ],
      routerCandidates: [],
      cleanupCandidates: [],
    });
    const result = parseOrganizeResponse(raw, validIds, { compactList });
    assert.equal(result.tagSuggestions.length, 2);
    const skill = result.tagSuggestions.find((t) => t.id === TEST_SKILL_ID);
    assert.ok(skill);
    assert.deepEqual(skill?.suggestedTags, ["fixtures"]);
  });

  it("falls back to capability name from compactList when AI omits name", () => {
    const compactList = [
      {
        id: TEST_SKILL_ID,
        kind: "skill" as const,
        name: "fixture-skill-alpha",
        tags: [],
      },
    ];
    const raw = JSON.stringify({
      summaryRu: "Сводка",
      summaryEn: "Summary",
      groups: [],
      tagSuggestions: [
        {
          id: TEST_SKILL_ID,
          suggestedTags: ["video"],
          confidence: "high",
        },
      ],
      routerCandidates: [
        { id: TEST_SKILL_ID, reason: "useful" },
      ],
      cleanupCandidates: [
        {
          id: TEST_SKILL_ID,
          reason: "dup",
          action: "resolve_duplicate",
        },
      ],
    });
    const result = parseOrganizeResponse(raw, validIds, { compactList });
    assert.equal(result.tagSuggestions[0].name, "fixture-skill-alpha");
    assert.equal(result.routerCandidates[0].name, "fixture-skill-alpha");
    assert.equal(result.cleanupCandidates[0].name, "fixture-skill-alpha");
  });
});

describe("MAX_ORGANIZE_ITEMS", () => {
  it("is 150", () => {
    assert.equal(MAX_ORGANIZE_ITEMS, 150);
  });
});
