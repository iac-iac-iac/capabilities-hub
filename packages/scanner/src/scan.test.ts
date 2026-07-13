import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { scan } from "./scan.js";

const FIXTURE_SKILL_ALPHA_ID = "0425db22ad56";
const FIXTURE_MCP_ID = "13f04ae92074";
const FIXTURE_RULE_ID = "a1c41ab97cde";
const FIXTURE_BUILTIN_ID = "e10b37b83604";

describe("scan with fixtures", () => {
  it("returns four deduplicated capabilities", async () => {
    const result = await scan({ fixtures: true });

    assert.equal(result.summary.totalCapabilities, 4);
    assert.equal(result.summary.byKind.skill, 2);
    assert.equal(result.summary.byKind["mcp-server"], 1);
    assert.equal(result.summary.byKind.rule, 1);
    assert.equal(result.summary.byKind["builtin-skill"], 0);
  });

  it("reports fixture-skill-alpha duplicate group with collision", async () => {
    const result = await scan({ fixtures: true });
    const dup = result.duplicates.find((d) => d.name === "fixture-skill-alpha");

    assert.ok(dup);
    assert.equal(dup.duplicateCount, 3);
    assert.equal(dup.collision, true);
    assert.equal(result.summary.duplicateGroups, 1);
    assert.equal(result.summary.collisionGroups, 1);
  });

  it("uses stable IDs compatible with organize fixtures", async () => {
    const result = await scan({ fixtures: true });
    const byName = new Map(result.capabilities.map((c) => [c.name, c.id]));

    assert.equal(byName.get("fixture-skill-alpha"), FIXTURE_SKILL_ALPHA_ID);
    assert.equal(byName.get("fixture-server"), FIXTURE_MCP_ID);
    assert.equal(byName.get("fixture-rule"), FIXTURE_RULE_ID);
    assert.equal(byName.get("fixture-builtin"), FIXTURE_BUILTIN_ID);
  });
});
