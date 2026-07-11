import { resolveActiveProviderSettings } from "./ai-providers.js";
import { chatCompletion } from "./chat.js";
import { normalizeAiConfig } from "./ai-config.js";
import type { HubConfig } from "./types.js";

const SYSTEM_PROMPT = `Ты переводишь описания AI skills для разработчика.
Переведи на понятный русский: что делает skill, когда применять, пример задачи.
2–4 предложения. Без маркетинга. Не дословный перевод — смысловой.`;

export async function translateToRussian(options: {
  name: string;
  description: string;
  bodyPreview?: string;
  config: HubConfig;
}): Promise<string> {
  const ai = normalizeAiConfig(options.config.ai);
  const { provider, settings } = resolveActiveProviderSettings(ai);

  const userContent = [
    `Skill: ${options.name}`,
    `Description (EN): ${options.description}`,
    options.bodyPreview ? `Preview: ${options.bodyPreview.slice(0, 500)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return chatCompletion({
    provider,
    settings,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    temperature: 0.3,
  });
}
