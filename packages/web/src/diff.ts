export type DiffLineKind = "same" | "removed" | "added";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
}

export function diffLines(previous: string, next: string): DiffLine[] {
  const prevLines = previous.split("\n");
  const nextLines = next.split("\n");
  const max = Math.max(prevLines.length, nextLines.length);
  const lines: DiffLine[] = [];

  for (let i = 0; i < max; i++) {
    const p = prevLines[i];
    const n = nextLines[i];
    if (p === n) {
      if (p !== undefined) lines.push({ kind: "same", text: p });
    } else {
      if (p !== undefined) lines.push({ kind: "removed", text: p });
      if (n !== undefined) lines.push({ kind: "added", text: n });
    }
  }
  return lines;
}
