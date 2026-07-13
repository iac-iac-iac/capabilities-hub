import { defaultOverlay, loadOverlay, saveOverlay } from "./overlay.js";
import type {
  ApplyTagSuggestionItem,
  ApplyTagSuggestionsResult,
} from "./types.js";

export function mergeTags(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tag of existing) {
    const trimmed = tag.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  for (const tag of incoming) {
    const trimmed = tag.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}

export async function applyTagSuggestions(
  items: ApplyTagSuggestionItem[],
  hubDir?: string,
): Promise<ApplyTagSuggestionsResult> {
  const overlay = await loadOverlay(hubDir);
  const resultItems: ApplyTagSuggestionsResult["items"] = [];
  let applied = 0;
  let skipped = 0;

  for (const item of items) {
    const incoming = item.tags.map((t) => t.trim()).filter(Boolean);
    if (incoming.length === 0) {
      skipped += 1;
      continue;
    }

    const current = overlay.capabilities[item.id] ?? defaultOverlay();
    const existingTags = current.tags ?? [];
    const merged = mergeTags(existingTags, incoming);
    const added = merged.filter(
      (tag) => !existingTags.some((t) => t.toLowerCase() === tag.toLowerCase()),
    );

    overlay.capabilities[item.id] = {
      ...current,
      tags: merged,
    };

    resultItems.push({ id: item.id, tags: merged, added });
    applied += 1;
  }

  if (applied > 0) {
    await saveOverlay(overlay, hubDir);
  }

  return { applied, skipped, items: resultItems };
}
