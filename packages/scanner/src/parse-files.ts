import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import matter from "gray-matter";
import { hashContent } from "./paths.js";
import type { SourceRef, SourceRoot } from "./types.js";

const SKILL_FILE = "SKILL.md";
const BODY_PREVIEW_LEN = 400;

export interface ParsedSkill {
  name: string;
  description?: string;
  bodyPreview?: string;
  frontmatter: Record<string, unknown>;
  source: SourceRef;
}

async function findSkillFiles(dir: string): Promise<string[]> {
  const results: string[] = [];

  async function walk(current: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile() && entry.name === SKILL_FILE) {
        results.push(full);
      }
    }
  }

  await walk(dir);
  return results;
}

export async function scanSkillsDir(
  dir: string,
  root: SourceRoot,
  writable: boolean,
): Promise<ParsedSkill[]> {
  const files = await findSkillFiles(dir);
  const skills: ParsedSkill[] = [];

  for (const filePath of files) {
    try {
      const [content, fileStat] = await Promise.all([
        readFile(filePath, "utf-8"),
        stat(filePath),
      ]);
      const parsed = matter(content);
      const folderName = basename(join(filePath, ".."));
      const name =
        typeof parsed.data.name === "string"
          ? parsed.data.name
          : folderName;
      const description =
        typeof parsed.data.description === "string"
          ? parsed.data.description.trim()
          : undefined;
      const body = parsed.content.trim();
      const bodyPreview = body.slice(0, BODY_PREVIEW_LEN) || undefined;

      skills.push({
        name,
        description,
        bodyPreview,
        frontmatter: parsed.data as Record<string, unknown>,
        source: {
          path: filePath,
          root,
          writable,
          lastModified: fileStat.mtime.toISOString(),
          contentHash: hashContent(content),
        },
      });
    } catch {
      // skip unreadable files
    }
  }

  return skills;
}

export async function scanRulesDir(
  dir: string,
  root: SourceRoot,
  writable: boolean,
): Promise<
  Array<{
    name: string;
    description?: string;
    bodyPreview?: string;
    frontmatter: Record<string, unknown>;
    source: SourceRef;
  }>
> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const rules = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".mdc")) continue;
    const filePath = join(dir, entry.name);
    try {
      const [content, fileStat] = await Promise.all([
        readFile(filePath, "utf-8"),
        stat(filePath),
      ]);
      const parsed = matter(content);
      const name = entry.name.replace(/\.mdc$/, "");
      const description =
        typeof parsed.data.description === "string"
          ? parsed.data.description.trim()
          : undefined;
      const body = parsed.content.trim();

      rules.push({
        name,
        description,
        bodyPreview: body.slice(0, BODY_PREVIEW_LEN) || undefined,
        frontmatter: parsed.data as Record<string, unknown>,
        source: {
          path: filePath,
          root,
          writable,
          lastModified: fileStat.mtime.toISOString(),
          contentHash: hashContent(content),
        },
      });
    } catch {
      // skip
    }
  }

  return rules;
}
