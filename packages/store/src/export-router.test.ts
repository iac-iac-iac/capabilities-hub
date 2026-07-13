import assert from "node:assert/strict";
import { access, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import matter from "gray-matter";
import { describe, it } from "node:test";
import {
  exportRouter,
  previewRouter,
  writeRouterSkillFile,
} from "./export-router.js";
import { resolveRouterFilePath } from "./generate-router.js";
import type { EnrichedCapability, HubConfig } from "./types.js";

const TEST_SKILL_ID = "0425db22ad56";
const TEST_MCP_ID = "13f04ae92074";

function mockCapability(
  partial: Partial<EnrichedCapability> & Pick<EnrichedCapability, "id" | "name" | "kind">,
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

const mockSkill = mockCapability({
  id: TEST_SKILL_ID,
  name: "fixture-skill-alpha",
  kind: "skill",
  description: "A fixture skill for testing",
});

const mockMcp = mockCapability({
  id: TEST_MCP_ID,
  name: "fixture-server",
  kind: "mcp-server",
  description: "Fixture MCP server",
});

const baseConfig: HubConfig = {
  version: 1,
  locale: "ru",
};

describe("writeRouterSkillFile", () => {
  it("creates directory and writes file", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-write-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-router-hub-"));
    const filePath = join(workspace, ".cursor", "skills", "test-router", "SKILL.md");
    const content = "---\nname: test-router\n---\n\n# Router\n";

    const result = await writeRouterSkillFile({ filePath, content, hubDir });

    assert.equal(result.written, true);
    assert.equal(await readFile(filePath, "utf-8"), content);
  });

  it("creates backup on overwrite", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-write-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-router-hub-"));
    const filePath = join(workspace, ".cursor", "skills", "test-router", "SKILL.md");
    const first = "---\nname: test-router\n---\n\n# First\n";
    const second = "---\nname: test-router\n---\n\n# Second\n";

    await writeRouterSkillFile({ filePath, content: first, hubDir });
    const result = await writeRouterSkillFile({ filePath, content: second, hubDir });

    assert.equal(result.written, true);
    assert.ok(result.backupPath);
    assert.equal(await readFile(filePath, "utf-8"), second);
    await access(result.backupPath!);
    assert.equal(await readFile(result.backupPath!, "utf-8"), first);
  });

  it("skips write when content unchanged", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-write-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-router-hub-"));
    const filePath = join(workspace, ".cursor", "skills", "test-router", "SKILL.md");
    const content = "---\nname: test-router\n---\n\n# Same\n";

    await writeRouterSkillFile({ filePath, content, hubDir });
    const result = await writeRouterSkillFile({ filePath, content, hubDir });

    assert.equal(result.written, false);
    assert.equal(result.backupPath, undefined);
  });
});

describe("previewRouter", () => {
  it("does not write file to workspace", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-preview-"));
    await writeFile(
      join(workspace, "package.json"),
      JSON.stringify({ name: "test-project" }),
      "utf-8",
    );

    const result = await previewRouter({
      capabilities: [mockSkill, mockMcp],
      config: baseConfig,
      request: {
        workspace,
        mode: "template",
        capabilityIds: [TEST_SKILL_ID, TEST_MCP_ID],
      },
    });

    assert.equal(result.written, false);
    assert.equal(result.dryRun, true);
    await assert.rejects(access(result.filePath));
  });
});

describe("exportRouter", () => {
  it("template mode writes SKILL.md with valid frontmatter", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-export-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-router-hub-"));
    await writeFile(
      join(workspace, "package.json"),
      JSON.stringify({ name: "test-project" }),
      "utf-8",
    );

    const result = await exportRouter({
      capabilities: [mockSkill, mockMcp],
      config: baseConfig,
      hubDir,
      request: {
        workspace,
        mode: "template",
        capabilityIds: [TEST_SKILL_ID, TEST_MCP_ID],
      },
    });

    assert.equal(result.written, true);
    assert.equal(result.dryRun, false);
    assert.equal(
      result.filePath,
      resolveRouterFilePath(workspace, "test-project-router"),
    );

    const raw = await readFile(result.filePath, "utf-8");
    const parsed = matter(raw);
    assert.equal(parsed.data.name, "test-project-router");
    assert.ok(String(parsed.data.description).length > 0);
    assert.match(raw, /fixture-skill-alpha/);
  });
});
