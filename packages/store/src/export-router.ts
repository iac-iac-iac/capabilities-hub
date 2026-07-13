import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
  generateRouter,
  type GenerateRouterOptions,
} from "./generate-router.js";
import { backupTimestamp, getBackupsDir } from "./paths.js";
import type { RouterExportResult } from "./types.js";

export interface WriteRouterSkillFileOptions {
  filePath: string;
  content: string;
  hubDir: string;
}

export interface WriteRouterSkillFileResult {
  previous?: string;
  backupPath?: string;
  written: boolean;
}

export async function writeRouterSkillFile(
  options: WriteRouterSkillFileOptions,
): Promise<WriteRouterSkillFileResult> {
  const { filePath, content, hubDir } = options;

  let previous: string | undefined;
  try {
    previous = await readFile(filePath, "utf-8");
  } catch {
    previous = undefined;
  }

  if (previous !== undefined && previous === content) {
    return { previous, written: false };
  }

  await mkdir(dirname(filePath), { recursive: true });

  let backupPath: string | undefined;
  if (previous !== undefined) {
    const backupsDir = getBackupsDir(hubDir);
    await mkdir(backupsDir, { recursive: true });
    const routerName = basename(dirname(filePath));
    backupPath = join(
      backupsDir,
      `${backupTimestamp()}_${routerName}_SKILL.md.bak`,
    );
    await writeFile(backupPath, previous, "utf-8");
  }

  await writeFile(filePath, content, "utf-8");
  return { previous, backupPath, written: true };
}

export async function previewRouter(
  options: GenerateRouterOptions & { hubDir?: string },
): Promise<RouterExportResult> {
  const hubDir = options.hubDir ?? (await import("./paths.js")).getHubDir();
  const result = await generateRouter({
    ...options,
    hubDir,
    request: { ...options.request, dryRun: true },
  });

  return {
    ...result,
    dryRun: true,
    written: false,
  };
}

export async function exportRouter(
  options: GenerateRouterOptions & { hubDir?: string },
): Promise<RouterExportResult> {
  const hubDir = options.hubDir ?? (await import("./paths.js")).getHubDir();
  const result = await generateRouter({
    ...options,
    hubDir,
    request: { ...options.request, dryRun: false },
  });

  const write = await writeRouterSkillFile({
    filePath: result.filePath,
    content: result.content,
    hubDir,
  });

  return {
    ...result,
    previous: write.previous ?? result.previous,
    dryRun: false,
    backupPath: write.backupPath,
    written: write.written,
  };
}
