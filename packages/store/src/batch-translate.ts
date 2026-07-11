import { patchOverlay } from "./overlay.js";
import { translateToRussian } from "./translate.js";
import { normalizeAiConfig } from "./ai-config.js";
import { resolveActiveProviderSettings } from "./ai-providers.js";
import type { EnrichedCapability, HubConfig } from "./types.js";

export interface BatchTranslateOptions {
  capabilities: EnrichedCapability[];
  config: HubConfig;
  hubDir?: string;
  force?: boolean;
  kind?: EnrichedCapability["kind"];
  delayMs?: number;
  onProgress?: (info: BatchTranslateProgress) => void;
}

export interface BatchTranslateProgress {
  current: number;
  total: number;
  name: string;
  status: "translating" | "done" | "skipped" | "failed";
}

export interface BatchTranslateItem {
  id: string;
  name: string;
  kind: EnrichedCapability["kind"];
  reason?: string;
}

export interface BatchTranslateResult {
  dryRun: boolean;
  total: number;
  eligible: number;
  translated: number;
  skipped: number;
  failed: BatchTranslateItem[];
  skippedItems: BatchTranslateItem[];
  translatedItems: Array<{
    id: string;
    name: string;
    customDescription: string;
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isEligible(
  cap: EnrichedCapability,
  force: boolean,
): { eligible: boolean; reason?: string } {
  if (!cap.description?.trim()) {
    return { eligible: false, reason: "нет EN description" };
  }
  if (!force && cap.overlay.customDescription?.trim()) {
    return { eligible: false, reason: "уже есть RU описание" };
  }
  return { eligible: true };
}

export function planBatchTranslate(
  capabilities: EnrichedCapability[],
  options: { force?: boolean; kind?: EnrichedCapability["kind"] },
): { eligible: EnrichedCapability[]; skipped: BatchTranslateItem[] } {
  let items = capabilities;
  if (options.kind) {
    items = items.filter((c) => c.kind === options.kind);
  }

  const eligible: EnrichedCapability[] = [];
  const skipped: BatchTranslateItem[] = [];

  for (const cap of items) {
    const check = isEligible(cap, options.force ?? false);
    if (check.eligible) {
      eligible.push(cap);
    } else {
      skipped.push({
        id: cap.id,
        name: cap.name,
        kind: cap.kind,
        reason: check.reason,
      });
    }
  }

  return { eligible, skipped };
}

export async function batchTranslate(
  options: BatchTranslateOptions & { dryRun?: boolean },
): Promise<BatchTranslateResult> {
  const {
    capabilities,
    config,
    hubDir,
    force = false,
    kind,
    delayMs = 300,
    onProgress,
    dryRun = false,
  } = options;

  const { eligible, skipped } = planBatchTranslate(capabilities, { force, kind });

  if (dryRun) {
    return {
      dryRun: true,
      total: capabilities.length,
      eligible: eligible.length,
      translated: 0,
      skipped: skipped.length,
      failed: [],
      skippedItems: skipped,
      translatedItems: eligible.map((c) => ({
        id: c.id,
        name: c.name,
        customDescription: "(dry-run)",
      })),
    };
  }

  if (!dryRun) {
    const ai = normalizeAiConfig(config.ai);
    try {
      resolveActiveProviderSettings(ai);
    } catch (e) {
      throw e instanceof Error
        ? e
        : new Error("AI provider не настроен");
    }
  }

  const translatedItems: BatchTranslateResult["translatedItems"] = [];
  const failed: BatchTranslateItem[] = [];
  const total = eligible.length;

  for (let i = 0; i < eligible.length; i++) {
    const cap = eligible[i];
    onProgress?.({
      current: i + 1,
      total,
      name: cap.name,
      status: "translating",
    });

    try {
      const customDescription = await translateToRussian({
        name: cap.name,
        description: cap.description!,
        bodyPreview: cap.bodyPreview,
        config,
      });

      await patchOverlay(
        cap.id,
        {
          customDescription,
          customDescriptionSource: "ai",
          customDescriptionGeneratedAt: new Date().toISOString(),
        },
        hubDir,
      );

      translatedItems.push({
        id: cap.id,
        name: cap.name,
        customDescription,
      });

      onProgress?.({
        current: i + 1,
        total,
        name: cap.name,
        status: "done",
      });
    } catch (e) {
      failed.push({
        id: cap.id,
        name: cap.name,
        kind: cap.kind,
        reason: e instanceof Error ? e.message : "unknown error",
      });
      onProgress?.({
        current: i + 1,
        total,
        name: cap.name,
        status: "failed",
      });
    }

    if (i < eligible.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return {
    dryRun: false,
    total: capabilities.length,
    eligible: eligible.length,
    translated: translatedItems.length,
    skipped: skipped.length,
    failed,
    skippedItems: skipped,
    translatedItems,
  };
}
