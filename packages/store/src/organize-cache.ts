import { readFile, writeFile } from "node:fs/promises";
import { ensureHubDir } from "./overlay.js";
import { getOrganizeCachePath } from "./paths.js";
import type { OrganizeCacheFile, OrganizeResult } from "./types.js";

export async function loadOrganizeCache(
  hubDir?: string,
): Promise<OrganizeCacheFile | null> {
  try {
    const raw = await readFile(getOrganizeCachePath(hubDir), "utf-8");
    const parsed = JSON.parse(raw) as OrganizeCacheFile;
    if (parsed.version !== 1 || !parsed.result) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveOrganizeCache(
  result: OrganizeResult,
  capabilityCount: number,
  hubDir?: string,
): Promise<void> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  const file: OrganizeCacheFile = {
    version: 1,
    result,
    capabilityCount,
  };
  await writeFile(
    getOrganizeCachePath(dir),
    JSON.stringify(file, null, 2),
    "utf-8",
  );
}
