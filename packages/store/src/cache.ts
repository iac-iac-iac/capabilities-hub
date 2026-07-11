import { readFile, writeFile } from "node:fs/promises";
import type { ScanResult } from "@capabilities-hub/scanner";
import { ensureHubDir, loadOverlay, mergeScanResult } from "./overlay.js";
import { getCachePath } from "./paths.js";
import type { CachedIndex, EnrichedCapability } from "./types.js";

export async function saveCache(
  result: ScanResult,
  hubDir?: string,
): Promise<CachedIndex> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  const overlay = await loadOverlay(dir);
  const merged = mergeScanResult(result, overlay.capabilities);
  const cached: CachedIndex = {
    version: 1,
    scannedAt: result.summary.scannedAt,
    summary: merged.summary,
    capabilities: merged.capabilities,
    duplicates: merged.duplicates,
  };
  await writeFile(getCachePath(dir), JSON.stringify(cached, null, 2), "utf-8");
  return cached;
}

export async function loadCache(hubDir?: string): Promise<CachedIndex | null> {
  try {
    const raw = await readFile(getCachePath(hubDir), "utf-8");
    const parsed = JSON.parse(raw) as CachedIndex;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getOrScan(
  scanFn: () => Promise<ScanResult>,
  hubDir?: string,
  force = false,
): Promise<CachedIndex> {
  if (!force) {
    const cached = await loadCache(hubDir);
    if (cached) return cached;
  }
  const result = await scanFn();
  return saveCache(result, hubDir);
}

export function findCapability(
  cache: CachedIndex,
  id: string,
): EnrichedCapability | undefined {
  return cache.capabilities.find((c) => c.id === id);
}
