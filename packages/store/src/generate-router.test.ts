import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { describe, it } from "node:test";
import {
  buildTemplatePayload,
  generateRouter,
  parseRouterResponse,
  renderRouterSkillMd,
  slugifyRouterName,
} from "./generate-router.js";
import { MAX_ORGANIZE_ITEMS } from "./organize-catalog.js";
import { createProfile } from "./profiles.js";
import type { EnrichedCapability, HubConfig } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_RESPONSE = join(
  __dirname,
  "..",
  "..",
  "..",
  "fixtures",
  "router",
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
  primarySource: {
    path: "/fixtures/cursor/skills/fixture-skill-alpha/SKILL.md",
    root: "cursor",
    writable: true,
    lastModified: new Date().toISOString(),
    contentHash: "abc",
  },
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

describe("slugifyRouterName", () => {
  it("slugifies project name and adds -router suffix", () => {
    assert.equal(slugifyRouterName("Capabilities Hub"), "capabilities-hub-router");
    assert.equal(slugifyRouterName("my-app"), "my-app-router");
  });

  it("does not duplicate -router suffix", () => {
    assert.equal(slugifyRouterName("my-app-router"), "my-app-router");
  });

  it("returns default name for empty input", () => {
    assert.equal(slugifyRouterName(""), "project-router");
  });
});

describe("renderRouterSkillMd", () => {
  it("produces valid frontmatter", () => {
    const content = renderRouterSkillMd({
      routerName: "test-project-router",
      projectName: "test-project",
      description: "Router for test project.",
      whenToUse: "When working in test-project.",
      includedSkills: [
        {
          name: "fixture-skill-alpha",
          path: "/fixtures/cursor/skills/fixture-skill-alpha/SKILL.md",
          reason: "For fixture tests",
        },
      ],
      includedMcp: [
        {
          name: "fixture-server",
          reason: "For MCP tests — call GetMcpTools first",
        },
      ],
      excludedPatterns: ["unused skills"],
      userNotes: "Test notes",
    });

    const parsed = matter(content);
    assert.equal(parsed.data.name, "test-project-router");
    assert.ok(String(parsed.data.description).includes("Router for test project"));
    assert.match(content, /## Skills for this project/);
    assert.match(content, /fixture-skill-alpha/);
    assert.match(content, /## MCP servers/);
    assert.match(content, /fixture-server/);
  });
});

describe("parseRouterResponse", () => {
  it("parses fenced JSON from fixture file", async () => {
    const raw = await readFile(FIXTURE_RESPONSE, "utf-8");
    const result = parseRouterResponse(raw, [mockSkill, mockMcp]);

    assert.ok(result.description.includes("Capabilities Hub"));
    assert.equal(result.includedSkills[0].name, "fixture-skill-alpha");
    assert.equal(result.includedMcp[0].name, "fixture-server");
    assert.equal(result.excludedPatterns.length, 2);
  });
});

describe("buildTemplatePayload", () => {
  it("splits skills and mcp from capabilities", () => {
    const payload = buildTemplatePayload(
      [mockSkill, mockMcp],
      "test-project",
      "My notes",
    );

    assert.equal(payload.includedSkills.length, 1);
    assert.equal(payload.includedMcp.length, 1);
    assert.equal(payload.includedSkills[0].path, mockSkill.primarySource.path);
    assert.equal(payload.userNotes, "My notes");
  });
});

describe("generateRouter", () => {
  it("template mode returns full SKILL.md with paths", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));
    await writeFile(
      join(workspace, "package.json"),
      JSON.stringify({ name: "test-project" }),
      "utf-8",
    );

    const result = await generateRouter({
      capabilities: [mockSkill, mockMcp],
      config: baseConfig,
      request: {
        workspace,
        mode: "template",
        capabilityIds: [TEST_SKILL_ID, TEST_MCP_ID],
        userNotes: "Fixture router",
      },
    });

    assert.equal(result.routerName, "test-project-router");
    assert.ok(result.filePath.endsWith("test-project-router\\SKILL.md") ||
      result.filePath.endsWith("test-project-router/SKILL.md"));
    assert.equal(result.includedSkills.length, 1);
    assert.equal(result.includedSkills[0].path, mockSkill.primarySource.path);
    assert.equal(result.dryRun, true);

    const parsed = matter(result.content);
    assert.equal(parsed.data.name, "test-project-router");
    assert.match(result.content, /\| Skill \| When \|/);
    assert.match(result.content, /Fixture router/);
  });

  it("resolves profileId from profiles.json", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));

    await createProfile(
      {
        id: "video",
        label: "Video",
        capabilityIds: [TEST_SKILL_ID],
      },
      hubDir,
    );

    const result = await generateRouter({
      capabilities: [mockSkill],
      config: baseConfig,
      hubDir,
      request: {
        workspace,
        mode: "template",
        profileId: "video",
      },
    });

    assert.equal(result.includedSkills.length, 1);
    assert.equal(result.includedSkills[0].name, "fixture-skill-alpha");
  });

  it("throws when profileId is unknown", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));

    await assert.rejects(
      () =>
        generateRouter({
          capabilities: [mockSkill],
          config: baseConfig,
          hubDir,
          request: {
            workspace,
            mode: "template",
            profileId: "missing",
          },
        }),
      /Profiles: профиль «missing» не найден/,
    );
  });

  it("throws when template mode has no capabilityIds", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));

    await assert.rejects(
      () =>
        generateRouter({
          capabilities: [mockSkill],
          config: baseConfig,
          request: {
            workspace,
            mode: "template",
          },
        }),
      /capabilityIds/,
    );
  });

  it("throws when ai-full exceeds MAX_ORGANIZE_ITEMS", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));
    await writeFile(
      join(workspace, "package.json"),
      JSON.stringify({ name: "big-project" }),
      "utf-8",
    );

    const manyCaps = Array.from({ length: MAX_ORGANIZE_ITEMS + 1 }, (_, i) =>
      mockCapability({
        id: `cap-${i}`,
        name: `skill-${i}`,
        kind: "skill",
      }),
    );

    await assert.rejects(
      () =>
        generateRouter({
          capabilities: manyCaps,
          config: baseConfig,
          request: {
            workspace,
            mode: "ai-full",
          },
        }),
      /слишком много capabilities/,
    );
  });

  it("throws when ai-selection exceeds MAX_ORGANIZE_ITEMS", async () => {
    const workspace = await mkdtemp(join(tmpdir(), "hub-router-"));
    await writeFile(
      join(workspace, "package.json"),
      JSON.stringify({ name: "big-project" }),
      "utf-8",
    );

    const manyCaps = Array.from({ length: MAX_ORGANIZE_ITEMS + 1 }, (_, i) =>
      mockCapability({
        id: `cap-${i}`,
        name: `skill-${i}`,
        kind: "skill",
      }),
    );

    await assert.rejects(
      () =>
        generateRouter({
          capabilities: manyCaps,
          config: baseConfig,
          request: {
            workspace,
            mode: "ai-selection",
            capabilityIds: manyCaps.map((c) => c.id),
          },
        }),
      /слишком много capabilities/,
    );
  });
});
