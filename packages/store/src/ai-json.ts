export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const closedFence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (closedFence?.[1]) return closedFence[1].trim();

  const openFence = trimmed.match(/```(?:json)?\s*([\s\S]*)$/i);
  if (openFence?.[1]) return openFence[1].trim();

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

function repairTrailingCommas(json: string): string {
  return json.replace(/,\s*([}\]])/g, "$1");
}

function repairTruncatedJson(json: string): string {
  let inString = false;
  let escape = false;
  const stack: string[] = [];

  for (const ch of json) {
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") stack.push("}");
    else if (ch === "[") stack.push("]");
    else if (ch === "}" || ch === "]") stack.pop();
  }

  let result = json;
  if (inString) result += '"';
  while (stack.length > 0) result += stack.pop();
  return result;
}

export function parseJsonObject(raw: string): Record<string, unknown> {
  const extracted = extractJsonString(raw);
  const candidates = [
    extracted,
    repairTrailingCommas(extracted),
    repairTruncatedJson(extracted),
    repairTruncatedJson(repairTrailingCommas(extracted)),
  ];

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch (e) {
      lastError = e;
    }
  }

  const preview = extracted.slice(0, 160).replace(/\s+/g, " ");
  const detail =
    lastError instanceof Error ? lastError.message : "invalid JSON";
  throw new Error(`${detail}; preview: ${preview}`);
}
