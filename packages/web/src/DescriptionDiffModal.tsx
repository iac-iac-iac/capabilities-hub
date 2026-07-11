import { useT } from "./LocaleContext";
import type { DescriptionUpdateResult } from "./api";

interface Props {
  result: DescriptionUpdateResult;
  onConfirm: () => void;
  onClose: () => void;
  saving: boolean;
}

function diffLines(previous: string, next: string): {
  kind: "same" | "removed" | "added";
  text: string;
}[] {
  const prevLines = previous.split("\n");
  const nextLines = next.split("\n");
  const max = Math.max(prevLines.length, nextLines.length);
  const lines: { kind: "same" | "removed" | "added"; text: string }[] = [];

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

export function DescriptionDiffModal({
  result,
  onConfirm,
  onClose,
  saving,
}: Props) {
  const t = useT();
  const unchanged = result.previous === result.next;
  const lines = diffLines(result.previous, result.next);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal modal-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="diff-title"
      >
        <div className="modal-header">
          <h2 id="diff-title">{t.diffTitle}</h2>
          <button type="button" className="btn" onClick={onClose}>
            {t.diffCancel}
          </button>
        </div>

        <p className="muted diff-path">
          <code>{result.filePath}</code>
        </p>

        {unchanged ? (
          <p className="diff-unchanged">{t.diffNoChanges}</p>
        ) : (
          <div className="diff-view">
            {lines.map((line, i) => (
              <div key={i} className={`diff-line diff-${line.kind}`}>
                <span className="diff-marker">
                  {line.kind === "removed" ? "−" : line.kind === "added" ? "+" : " "}
                </span>
                <span className="diff-text">{line.text || " "}</span>
              </div>
            ))}
          </div>
        )}

        <div className="diff-compare">
          <div className="diff-col">
            <h4>{t.diffBefore}</h4>
            <pre className="diff-pre">{result.previous || t.noDescription}</pre>
          </div>
          <div className="diff-col">
            <h4>{t.diffAfter}</h4>
            <pre className="diff-pre">{result.next || t.noDescription}</pre>
          </div>
        </div>

        <div className="actions diff-actions">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            {t.diffCancel}
          </button>
          {!unchanged && (
            <button
              type="button"
              className="btn primary"
              onClick={onConfirm}
              disabled={saving}
            >
              {saving ? t.saving : t.diffConfirm}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
