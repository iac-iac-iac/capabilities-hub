import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import matter from "gray-matter";
import { getBackupsDir } from "./paths.js";
import type { DescriptionUpdateResult } from "./types.js";

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export async function updateSkillDescription(options: {
  filePath: string;
  description: string;
  hubDir: string;
  dryRun?: boolean;
}): Promise<DescriptionUpdateResult> {
  const { filePath, description, hubDir, dryRun = false } = options;
  const content = await readFile(filePath, "utf-8");
  const parsed = matter(content);
  const previous =
    typeof parsed.data.description === "string"
      ? parsed.data.description.trim()
      : "";

  if (previous === description.trim()) {
    return {
      filePath,
      previous,
      next: description.trim(),
      dryRun,
    };
  }

  parsed.data.description = description.trim();
  const nextContent = matter.stringify(parsed.content, parsed.data);

  let backupPath: string | undefined;
  if (!dryRun) {
    const backupsDir = getBackupsDir(hubDir);
    await mkdir(backupsDir, { recursive: true });
    const skillName = basename(join(filePath, ".."));
    backupPath = join(
      backupsDir,
      `${timestamp()}_${skillName}_SKILL.md.bak`,
    );
    await writeFile(backupPath, content, "utf-8");
    await writeFile(filePath, nextContent, "utf-8");
  }

  return {
    filePath,
    previous,
    next: description.trim(),
    backupPath,
    dryRun,
  };
}
