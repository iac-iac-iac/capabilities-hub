import type { AiProviderId, AiProviderSettings } from "./ai-providers.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionOptions {
  provider: AiProviderId;
  settings: AiProviderSettings;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

async function parseOpenAiStyleResponse(
  response: Response,
  providerLabel: string,
): Promise<string> {
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${providerLabel} API error: ${response.status} ${text}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error(`Пустой ответ от ${providerLabel}`);
  return content;
}

async function openAiCompatibleChat(
  url: string,
  apiKey: string | undefined,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  extraHeaders?: Record<string, string>,
  options?: { maxTokens?: number; jsonMode?: boolean },
): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...extraHeaders,
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const body: Record<string, unknown> = { model, messages, temperature };
  if (options?.maxTokens) body.max_tokens = options.maxTokens;
  if (options?.jsonMode) body.response_format = { type: "json_object" };

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  return parseOpenAiStyleResponse(response, "OpenAI-compatible");
}

async function chatWithOpenAi(
  settings: AiProviderSettings,
  messages: ChatMessage[],
  temperature: number,
  options?: { maxTokens?: number; jsonMode?: boolean },
): Promise<string> {
  return openAiCompatibleChat(
    "https://api.openai.com/v1/chat/completions",
    settings.apiKey,
    settings.model ?? "gpt-4o-mini",
    messages,
    temperature,
    undefined,
    options,
  );
}

async function chatWithOpenRouter(
  settings: AiProviderSettings,
  messages: ChatMessage[],
  temperature: number,
  options?: { maxTokens?: number; jsonMode?: boolean },
): Promise<string> {
  return openAiCompatibleChat(
    "https://openrouter.ai/api/v1/chat/completions",
    settings.apiKey,
    settings.model ?? "openai/gpt-4o-mini",
    messages,
    temperature,
    {
      "HTTP-Referer": "https://capabilities-hub.local",
      "X-OpenRouter-Title": "Capabilities Hub",
    },
    options,
  );
}

async function chatWithKie(
  settings: AiProviderSettings,
  messages: ChatMessage[],
  temperature: number,
  options?: { maxTokens?: number; jsonMode?: boolean },
): Promise<string> {
  const model = settings.model ?? "gpt-5-2";
  const url = `https://api.kie.ai/${model}/v1/chat/completions`;
  return openAiCompatibleChat(
    url,
    settings.apiKey,
    model,
    messages,
    temperature,
    undefined,
    options,
  );
}

async function chatWithAnthropic(
  settings: AiProviderSettings,
  messages: ChatMessage[],
  temperature: number,
): Promise<string> {
  const system = messages.find((m) => m.role === "system")?.content;
  const userMessages = messages.filter((m) => m.role !== "system");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": settings.apiKey!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: settings.model ?? "claude-3-5-haiku-20241022",
      max_tokens: 1024,
      temperature,
      system,
      messages: userMessages.map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      })),
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic API error: ${response.status} ${text}`);
  }

  const data = (await response.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const text = data.content
    ?.filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("Пустой ответ от Anthropic");
  return text;
}

async function chatWithOllama(
  settings: AiProviderSettings,
  messages: ChatMessage[],
  temperature: number,
): Promise<string> {
  const base = (settings.baseUrl ?? "http://127.0.0.1:11434").replace(
    /\/$/,
    "",
  );
  const response = await fetch(`${base}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: settings.model ?? "llama3.2",
      messages,
      stream: false,
      options: { temperature },
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama error: ${response.status} ${text}`);
  }

  const data = (await response.json()) as {
    message?: { content?: string };
  };
  const content = data.message?.content?.trim();
  if (!content) throw new Error("Пустой ответ от Ollama");
  return content;
}

async function chatWithCursorSdk(
  settings: AiProviderSettings,
  messages: ChatMessage[],
): Promise<string> {
  const prompt = messages
    .map((m) => {
      if (m.role === "system") return `System: ${m.content}`;
      if (m.role === "user") return `User: ${m.content}`;
      return `Assistant: ${m.content}`;
    })
    .join("\n\n");

  try {
    const { Agent } = await import("@cursor/sdk");
    const result = await Agent.prompt(prompt, {
      apiKey: settings.apiKey!,
      model: { id: settings.model ?? "composer-2.5-fast" },
    });
    const text = result.result?.trim();
    if (!text) throw new Error("Пустой ответ от Cursor SDK");
    return text;
  } catch (e) {
    if (e instanceof Error && e.message.includes("Cannot find package")) {
      throw new Error(
        "Пакет @cursor/sdk не установлен. Выполните: pnpm add @cursor/sdk",
      );
    }
    throw e;
  }
}

export async function chatCompletion(
  options: ChatCompletionOptions,
): Promise<string> {
  const temperature = options.temperature ?? 0.3;
  const { provider, settings } = options;
  const chatOpts = {
    maxTokens: options.maxTokens,
    jsonMode: options.jsonMode,
  };

  switch (provider) {
    case "openai":
      return chatWithOpenAi(settings, options.messages, temperature, chatOpts);
    case "openrouter":
      return chatWithOpenRouter(
        settings,
        options.messages,
        temperature,
        chatOpts,
      );
    case "kie":
      return chatWithKie(settings, options.messages, temperature, chatOpts);
    case "anthropic":
      return chatWithAnthropic(settings, options.messages, temperature);
    case "ollama":
      return chatWithOllama(settings, options.messages, temperature);
    case "cursor-sdk":
      return chatWithCursorSdk(settings, options.messages);
    default:
      throw new Error(`Unsupported provider: ${provider}`);
  }
}
