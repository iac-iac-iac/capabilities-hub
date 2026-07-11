import { readFile, writeFile } from "node:fs/promises";
import { normalizeAiConfig, publicAiConfig } from "./ai-config.js";
import { ensureHubDir } from "./overlay.js";
import { getConfigPath } from "./paths.js";
import type { HubConfig } from "./types.js";
import type { AiProviderId } from "./ai-providers.js";

const DEFAULT_CONFIG: HubConfig = {
  version: 1,
  locale: "ru",
  ai: {
    provider: "openai",
    providers: {
      openai: { model: "gpt-4o-mini" },
    },
  },
};

export async function loadConfig(hubDir?: string): Promise<HubConfig> {
  try {
    const raw = await readFile(getConfigPath(hubDir), "utf-8");
    const parsed = JSON.parse(raw) as HubConfig;
    const ai = normalizeAiConfig(parsed.ai);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      ai: ai ?? DEFAULT_CONFIG.ai,
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export async function saveConfig(
  config: HubConfig,
  hubDir?: string,
): Promise<void> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  const toSave: HubConfig = {
    ...config,
    ai: normalizeAiConfig(config.ai),
  };
  await writeFile(getConfigPath(dir), JSON.stringify(toSave, null, 2), "utf-8");
}

export function getPublicConfig(config: HubConfig) {
  return {
    version: config.version,
    locale: config.locale,
    workspace: config.workspace,
    ai: publicAiConfig(normalizeAiConfig(config.ai)),
  };
}

export { maskApiKey, isMaskedKey, mergeProviderPatch } from "./ai-config.js";
export type { AiProviderId };
