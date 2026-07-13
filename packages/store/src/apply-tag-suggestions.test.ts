import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  applyTagSuggestions,
  mergeTags,
} from "./apply-tag-suggestions.js";
import { getOverlayPath } from "./paths.js";

describe("mergeTags", () => {
  it("dedupes case-insensitively", () => {
    assert.deepEqual(mergeTags(["video"], ["Video", "VIDEO"]), ["video"]);
  });

  it("preserves existing order and appends new tags", () => {
    assert.deepEqual(mergeTags(["alpha", "beta"], ["gamma", "Alpha"]), [
      "alpha",
      "beta",
      "gamma",
    ]);
  });

  it("skips empty and whitespace-only tags", () => {
    assert.deepEqual(mergeTags(["a"], ["", "  ", "b"]), ["a", "b"]);
  });
});

describe("applyTagSuggestions", () => {
  it("merges tags into overlay in one save", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-apply-tags-"));
    const capA = "cap-a";
    const capB = "cap-b";

    const result = await applyTagSuggestions(
      [
        { id: capA, tags: ["fixtures", "testing"] },
        { id: capB, tags: ["mcp"] },
      ],
      hubDir,
    );

    assert.equal(result.applied, 2);
    assert.equal(result.skipped, 0);
    assert.deepEqual(result.items[0].added, ["fixtures", "testing"]);
    assert.deepEqual(result.items[1].added, ["mcp"]);

    const raw = await readFile(getOverlayPath(hubDir), "utf-8");
    const overlay = JSON.parse(raw) as {
      capabilities: Record<string, { tags: string[] }>;
    };
    assert.deepEqual(overlay.capabilities[capA].tags, ["fixtures", "testing"]);
    assert.deepEqual(overlay.capabilities[capB].tags, ["mcp"]);
  });

  it("merges with existing tags without duplicates", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-apply-tags-"));
    const capId = "cap-existing";

    await applyTagSuggestions([{ id: capId, tags: ["video"] }], hubDir);
    const result = await applyTagSuggestions(
      [{ id: capId, tags: ["Video", "editing"] }],
      hubDir,
    );

    assert.equal(result.applied, 1);
    assert.deepEqual(result.items[0].tags, ["video", "editing"]);
    assert.deepEqual(result.items[0].added, ["editing"]);
  });

  it("skips items with empty tags", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-apply-tags-"));
    const result = await applyTagSuggestions(
      [
        { id: "cap-a", tags: [] },
        { id: "cap-b", tags: ["  "] },
      ],
      hubDir,
    );

    assert.equal(result.applied, 0);
    assert.equal(result.skipped, 2);
    assert.equal(result.items.length, 0);
  });
});
