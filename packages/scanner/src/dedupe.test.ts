import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dedupeSkills } from "./dedupe.js";
import type { ParsedSkill } from "./parse-files.js";

function mockSkill(
  name: string,
  root: ParsedSkill["source"]["root"],
  path: string,
  contentHash: string,
): ParsedSkill {
  return {
    name,
    description: `Description for ${name}`,
    bodyPreview: "preview",
    frontmatter: { name },
    source: {
      path,
      root,
      writable: root === "cursor" || root === "project",
      lastModified: new Date().toISOString(),
      contentHash,
    },
  };
}

describe("dedupeSkills", () => {
  it("returns single skill without duplicate flags", () => {
    const { capabilities, duplicates } = dedupeSkills([
      mockSkill("solo-skill", "cursor", "/cursor/skills/solo/SKILL.md", "hash1"),
    ]);

    assert.equal(capabilities.length, 1);
    assert.equal(duplicates.length, 0);
    assert.equal(capabilities[0].dedup?.duplicateCount, 1);
    assert.equal(capabilities[0].dedup?.collision, false);
    assert.equal(capabilities[0].dedup?.isDuplicate, false);
  });

  it("detects collision when same name has different content hashes", () => {
    const { capabilities, duplicates } = dedupeSkills([
      mockSkill("dup-skill", "cursor", "/cursor/skills/dup/SKILL.md", "hash-a"),
      mockSkill("dup-skill", "agents", "/agents/skills/dup/SKILL.md", "hash-b"),
      mockSkill("dup-skill", "claude", "/claude/skills/dup/SKILL.md", "hash-c"),
    ]);

    assert.equal(capabilities.length, 1);
    assert.equal(duplicates.length, 1);
    assert.equal(duplicates[0].duplicateCount, 3);
    assert.equal(duplicates[0].collision, true);
    assert.equal(capabilities[0].dedup?.collision, true);
    assert.equal(capabilities[0].dedup?.duplicateCount, 3);
  });

  it("picks cursor as primary over agents and claude", () => {
    const { capabilities } = dedupeSkills([
      mockSkill("prio-skill", "claude", "/claude/skills/prio/SKILL.md", "same"),
      mockSkill("prio-skill", "agents", "/agents/skills/prio/SKILL.md", "same"),
      mockSkill("prio-skill", "cursor", "/cursor/skills/prio/SKILL.md", "same"),
    ]);

    assert.equal(capabilities[0].primarySource.root, "cursor");
    assert.equal(capabilities[0].primarySource.path, "/cursor/skills/prio/SKILL.md");
  });

  it("marks skills-cursor root as builtin-skill", () => {
    const { capabilities } = dedupeSkills([
      mockSkill(
        "builtin-test",
        "skills-cursor",
        "/cursor/skills-cursor/builtin-test/SKILL.md",
        "hash-builtin",
      ),
    ]);

    assert.equal(capabilities[0].kind, "builtin-skill");
  });
});
