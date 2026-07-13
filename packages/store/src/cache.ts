import { readFile, writeFile } from "node:fs/promises";
import type { ScanResult } from "@capabilities-hub/scanner";
import {
  ensureHubDir,
  loadOverlay,
  mergeCapability,
  mergeScanResult,
} from "./overlay.js";
import { getCachePath } from "./paths.js";
import type { CachedIndex, EnrichedCapability } from "./types.js";

export type ScanSource = "fixtures" | "live";

export interface GetOrScanOptions {
  /** Whether the caller expects fixture paths (./fixtures). */
  fixtures?: boolean;
  /** When false, scan runs in memory only and does not overwrite index.cache.json. */
  persist?: boolean;
}

export function detectScanSource(summary: ScanResult["summary"]): ScanSource {
  const skillsPath = summary.paths?.cursorSkills ?? "";
  return skillsPath.toLowerCase().includes("fixtures") ? "fixtures" : "live";
}

export function cachedScanSource(cached: CachedIndex): ScanSource {
  return cached.scanSource ?? detectScanSource(cached.summary);
}

/** Re-apply overlay.json onto a cached index (overlay is source of truth). */
export async function applyOverlayToCachedIndex(
  cached: CachedIndex,
  hubDir?: string,
): Promise<CachedIndex> {
  const overlay = await loadOverlay(hubDir);
  return {
    ...cached,
    capabilities: cached.capabilities.map((cap) =>
      mergeCapability(cap, overlay.capabilities),
    ),
  };
}

/** Persist overlay changes into index.cache.json when a live cache exists. */
export async function syncCacheOverlays(
  hubDir?: string,
): Promise<CachedIndex | null> {
  const cached = await loadCache(hubDir);
  if (!cached) return null;
  const next = await applyOverlayToCachedIndex(cached, hubDir);
  if (cachedScanSource(next) === "live") {
    const dir = hubDir ?? (await import("./paths.js")).getHubDir();
    await ensureHubDir(dir);
    await writeFile(getCachePath(dir), JSON.stringify(next, null, 2), "utf-8");
  }
  return next;
}

export async function buildCachedIndex(
  result: ScanResult,
  hubDir?: string,
): Promise<CachedIndex> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  const overlay = await loadOverlay(dir);
  const merged = mergeScanResult(result, overlay.capabilities);
  return {
    version: 1,
    scannedAt: result.summary.scannedAt,
    summary: merged.summary,
    capabilities: merged.capabilities,
    duplicates: merged.duplicates,
    scanSource: detectScanSource(result.summary),
  };
}

export async function saveCache(
  result: ScanResult,
  hubDir?: string,
): Promise<CachedIndex> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  const cached = await buildCachedIndex(result, dir);
  if (cached.scanSource === "live") {
    await writeFile(getCachePath(dir), JSON.stringify(cached, null, 2), "utf-8");
  }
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
  options: GetOrScanOptions = {},
): Promise<CachedIndex> {
  const wantFixtures = options.fixtures ?? false;
  const persist = options.persist ?? true;
  const expectedSource: ScanSource = wantFixtures ? "fixtures" : "live";

  if (!force) {
    const cached = await loadCache(hubDir);
    if (cached && cachedScanSource(cached) === expectedSource) {
      return applyOverlayToCachedIndex(cached, hubDir);
    }
  }

  const result = await scanFn();
  const cached = await buildCachedIndex(result, hubDir);

  if (persist && cached.scanSource === "live") {
    const dir = hubDir ?? (await import("./paths.js")).getHubDir();
    await ensureHubDir(dir);
    await writeFile(getCachePath(dir), JSON.stringify(cached, null, 2), "utf-8");
  }

  return cached;
}

export function findCapability(
  cache: CachedIndex,
  id: string,
): EnrichedCapability | undefined {
  return cache.capabilities.find((c) => c.id === id);
}
