import type { AiConfig, AiProviderId, AiProviderSettings } from "./ai-providers.js";
import { getProviderMeta } from "./ai-providers.js";
import type { HubConfig } from "./types.js";

export function normalizeAiConfig(raw?: HubConfig["ai"]): AiConfig | undefined {
  if (!raw) return undefined;

  const provider = (raw.provider ?? "openai") as AiProviderId;
  const providers: Partial<Record<AiProviderId, AiProviderSettings>> = {
    ...(raw.providers ?? {}),
  };

  // Migrate legacy flat apiKey/model
  if (raw.apiKey || raw.model) {
    const existing = providers[provider] ?? {};
    providers[provider] = {
      ...existing,
      apiKey: existing.apiKey ?? raw.apiKey,
      model: existing.model ?? raw.model,
    };
  }

  for (const meta of [getProviderMeta(provider)]) {
    const entry = providers[provider] ?? {};
    providers[provider] = {
      model: entry.model ?? meta.defaultModel,
      baseUrl: entry.baseUrl ?? meta.defaultBaseUrl,
      apiKey: entry.apiKey,
    };
  }

  return { provider, providers };
}

export function maskProviderSettings(
  settings?: AiProviderSettings,
): AiProviderSettings | undefined {
  if (!settings) return undefined;
  return {
    ...settings,
    apiKey: settings.apiKey ? maskApiKey(settings.apiKey) : undefined,
  };
}

export function maskApiKey(key?: string): string | undefined {
  if (!key) return undefined;
  if (key.length <= 8) return "***";
  return `${key.slice(0, 4)}...${key.slice(-4)}`;
}

export function isMaskedKey(value?: string): boolean {
  return !!value && value.includes("...");
}

export function mergeProviderPatch(
  current: AiConfig,
  patch: {
    provider?: AiProviderId;
    providers?: Partial<Record<AiProviderId, AiProviderSettings>>;
  },
): AiConfig {
  const provider = patch.provider ?? current.provider;
  const providers = { ...current.providers };

  if (patch.providers) {
    for (const [id, settings] of Object.entries(patch.providers)) {
      const pid = id as AiProviderId;
      const prev = providers[pid] ?? {};
      const next = { ...prev, ...settings };
      if (settings?.apiKey !== undefined && isMaskedKey(settings.apiKey)) {
        next.apiKey = prev.apiKey;
      }
      providers[pid] = next;
    }
  }

  return normalizeAiConfig({ provider, providers })!;
}

export function publicAiConfig(ai?: AiConfig) {
  if (!ai) return undefined;
  const providers: Partial<Record<AiProviderId, AiProviderSettings>> = {};
  for (const [id, settings] of Object.entries(ai.providers ?? {})) {
    providers[id as AiProviderId] = maskProviderSettings(settings);
  }
  return { provider: ai.provider, providers };
}
