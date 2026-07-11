import type { Capability, CapabilityKind, DuplicateReport } from "./types.js";
import type { ParsedSkill } from "./parse-files.js";
import { stableId } from "./paths.js";

const ROOT_PRIORITY: Record<string, number> = {
  cursor: 0,
  project: 1,
  agents: 2,
  claude: 3,
  fixture: 4,
  "skills-cursor": 5,
};

function pickPrimary(sources: Capability["sources"]): Capability["sources"][0] {
  return [...sources].sort(
    (a, b) => (ROOT_PRIORITY[a.root] ?? 99) - (ROOT_PRIORITY[b.root] ?? 99),
  )[0];
}

export function dedupeSkills(rawSkills: ParsedSkill[]): {
  capabilities: Capability[];
  duplicates: DuplicateReport[];
} {
  const groups = new Map<string, ParsedSkill[]>();

  for (const skill of rawSkills) {
    const key = skill.name.toLowerCase();
    const existing = groups.get(key) ?? [];
    existing.push(skill);
    groups.set(key, existing);
  }

  const capabilities: Capability[] = [];
  const duplicates: DuplicateReport[] = [];

  for (const [, items] of groups) {
    const hashes = new Set(items.map((i) => i.source.contentHash));
    const collision = hashes.size > 1;
    const primary = pickPrimary(items.map((i) => i.source));
    const primaryItem =
      items.find((i) => i.source.path === primary.path) ?? items[0];
    const kind: CapabilityKind =
      primaryItem.source.root === "skills-cursor" ? "builtin-skill" : "skill";

    const sources = items.map((i) => i.source);
    const duplicateCount = sources.length;

    const cap: Capability = {
      id: stableId(kind, primaryItem.name),
      kind,
      name: primaryItem.name,
      canonicalKey: primaryItem.name,
      sources,
      primarySource: primary,
      description: primaryItem.description,
      bodyPreview: primaryItem.bodyPreview,
      frontmatter: primaryItem.frontmatter,
      dedup: {
        isDuplicate: duplicateCount > 1,
        duplicateCount,
        collision,
      },
    };

    capabilities.push(cap);

    if (duplicateCount > 1) {
      duplicates.push({
        name: primaryItem.name,
        duplicateCount,
        collision,
        sources: sources.map((s) => ({
          root: s.root,
          path: s.path,
          contentHash: s.contentHash,
        })),
      });
    }
  }

  capabilities.sort((a, b) => a.name.localeCompare(b.name));
  duplicates.sort((a, b) => b.duplicateCount - a.duplicateCount);

  return { capabilities, duplicates };
}

export function skillsToRawCapabilities(skills: ParsedSkill[]): Capability[] {
  return skills.map((skill) => {
    const kind: CapabilityKind =
      skill.source.root === "skills-cursor" ? "builtin-skill" : "skill";
    return {
      id: stableId(kind, `${skill.source.root}:${skill.source.path}`),
      kind,
      name: skill.name,
      canonicalKey: skill.name,
      sources: [skill.source],
      primarySource: skill.source,
      description: skill.description,
      bodyPreview: skill.bodyPreview,
      frontmatter: skill.frontmatter,
    };
  });
}
