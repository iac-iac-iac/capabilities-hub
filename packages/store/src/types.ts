import type { Capability, ScanResult } from "@capabilities-hub/scanner";

import type { AiConfig } from "./ai-providers.js";

export type CustomDescriptionSource = "manual" | "ai" | "ai-edited";

export interface CapabilityOverlay {
  customDescription?: string;
  customDescriptionSource?: CustomDescriptionSource;
  customDescriptionGeneratedAt?: string;
  whenToUse?: string;
  promptTemplate?: string;
  tags: string[];
  markedUnused?: boolean;
}

export interface OverlayFile {
  version: 1;
  capabilities: Record<string, CapabilityOverlay>;
}

export interface HubConfig {
  version: 1;
  locale: "ru" | "en";
  workspace?: string;
  ai?: AiConfig & {
    /** @deprecated use providers[provider].apiKey */
    apiKey?: string;
    /** @deprecated use providers[provider].model */
    model?: string;
  };
}

export interface CachedIndex {
  version: 1;
  scannedAt: string;
  summary: ScanResult["summary"];
  capabilities: EnrichedCapability[];
  duplicates: ScanResult["duplicates"];
}

export interface EnrichedCapability extends Capability {
  overlay: CapabilityOverlay;
}

export interface DescriptionUpdateResult {
  filePath: string;
  previous: string;
  next: string;
  backupPath?: string;
  dryRun: boolean;
}
