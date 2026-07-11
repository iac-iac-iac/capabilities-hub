import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Capability } from "@capabilities-hub/scanner";
import { getOverlayPath } from "./paths.js";
import type {
  CapabilityOverlay,
  EnrichedCapability,
  OverlayFile,
} from "./types.js";

const EMPTY_OVERLAY: CapabilityOverlay = { tags: [] };

export function defaultOverlay(): CapabilityOverlay {
  return { tags: [] };
}

export async function ensureHubDir(hubDir: string): Promise<void> {
  await mkdir(hubDir, { recursive: true });
}

export async function loadOverlay(hubDir?: string): Promise<OverlayFile> {
  const path = getOverlayPath(hubDir);
  try {
    const raw = await readFile(path, "utf-8");
    const parsed = JSON.parse(raw) as OverlayFile;
    if (parsed.version !== 1 || !parsed.capabilities) {
      return { version: 1, capabilities: {} };
    }
    return parsed;
  } catch {
    return { version: 1, capabilities: {} };
  }
}

export async function saveOverlay(
  overlay: OverlayFile,
  hubDir?: string,
): Promise<void> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  await writeFile(getOverlayPath(dir), JSON.stringify(overlay, null, 2), "utf-8");
}

export function mergeCapability(
  capability: Capability,
  overlayMap: Record<string, CapabilityOverlay>,
): EnrichedCapability {
  const overlay = overlayMap[capability.id] ?? defaultOverlay();
  return {
    ...capability,
    overlay: {
      ...EMPTY_OVERLAY,
      ...overlay,
      tags: overlay.tags ?? [],
    },
  };
}

export function mergeScanResult(
  result: import("@capabilities-hub/scanner").ScanResult,
  overlayMap: Record<string, CapabilityOverlay>,
): {
  capabilities: EnrichedCapability[];
  summary: typeof result.summary;
  duplicates: typeof result.duplicates;
} {
  return {
    summary: result.summary,
    duplicates: result.duplicates,
    capabilities: result.capabilities.map((cap) =>
      mergeCapability(cap, overlayMap),
    ),
  };
}

export async function patchOverlay(
  capabilityId: string,
  patch: Partial<CapabilityOverlay>,
  hubDir?: string,
): Promise<CapabilityOverlay> {
  const overlay = await loadOverlay(hubDir);
  const current = overlay.capabilities[capabilityId] ?? defaultOverlay();
  const next: CapabilityOverlay = {
    ...current,
    ...patch,
    tags: patch.tags ?? current.tags ?? [],
  };
  overlay.capabilities[capabilityId] = next;
  await saveOverlay(overlay, hubDir);
  return next;
}
