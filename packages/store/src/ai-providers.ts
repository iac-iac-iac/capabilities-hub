export type AiProviderId =
  | "openai"
  | "openrouter"
  | "kie"
  | "cursor-sdk"
  | "anthropic"
  | "ollama";

export interface AiProviderSettings {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
}

export interface AiConfig {
  provider: AiProviderId;
  providers: Partial<Record<AiProviderId, AiProviderSettings>>;
}

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  description: string;
  requiresApiKey: boolean;
  defaultModel: string;
  defaultBaseUrl?: string;
  docsUrl: string;
  keyHint: string;
}

export const AI_PROVIDER_CATALOG: AiProviderMeta[] = [
  {
    id: "openai",
    name: "OpenAI",
    description: "Прямой API OpenAI (GPT-4o mini и др.)",
    requiresApiKey: true,
    defaultModel: "gpt-4o-mini",
    docsUrl: "https://platform.openai.com/api-keys",
    keyHint: "sk-...",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    description: "Единый API для сотен моделей (OpenAI, Anthropic, Google…)",
    requiresApiKey: true,
    defaultModel: "openai/gpt-4o-mini",
    docsUrl: "https://openrouter.ai/docs/api/reference/overview",
    keyHint: "sk-or-...",
  },
  {
    id: "kie",
    name: "Kie.ai",
    description: "Агрегатор моделей; chat API совместим с OpenAI",
    requiresApiKey: true,
    defaultModel: "gpt-5-2",
    docsUrl: "https://docs.kie.ai",
    keyHint: "Ключ с kie.ai/api-key",
  },
  {
    id: "cursor-sdk",
    name: "Cursor SDK",
    description: "Cursor Agent API (@cursor/sdk) — CURSOR_API_KEY",
    requiresApiKey: true,
    defaultModel: "composer-2.5-fast",
    docsUrl: "https://cursor.com/docs/sdk/typescript",
    keyHint: "CURSOR_API_KEY",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    description: "Прямой API Claude",
    requiresApiKey: true,
    defaultModel: "claude-3-5-haiku-20241022",
    docsUrl: "https://docs.anthropic.com/en/api/getting-started",
    keyHint: "sk-ant-...",
  },
  {
    id: "ollama",
    name: "Ollama (локально)",
    description: "Локальные модели без облачного ключа",
    requiresApiKey: false,
    defaultModel: "llama3.2",
    defaultBaseUrl: "http://127.0.0.1:11434",
    docsUrl: "https://ollama.com",
    keyHint: "Не требуется",
  },
];

export function getProviderMeta(id: AiProviderId): AiProviderMeta {
  const meta = AI_PROVIDER_CATALOG.find((p) => p.id === id);
  if (!meta) throw new Error(`Unknown provider: ${id}`);
  return meta;
}

export function resolveActiveProviderSettings(
  ai: AiConfig | undefined,
): { provider: AiProviderId; settings: AiProviderSettings } {
  if (!ai) {
    throw new Error(
      "AI не настроен. Откройте Настройки и выберите провайдера.",
    );
  }

  const provider = ai.provider;
  const meta = getProviderMeta(provider);
  const stored = ai.providers?.[provider] ?? {};
  const settings: AiProviderSettings = {
    model: stored.model ?? meta.defaultModel,
    baseUrl: stored.baseUrl ?? meta.defaultBaseUrl,
    apiKey: stored.apiKey,
  };

  if (meta.requiresApiKey && !settings.apiKey?.trim()) {
    throw new Error(
      `API key не настроен для ${meta.name}. Откройте Настройки.`,
    );
  }

  return { provider, settings };
}
