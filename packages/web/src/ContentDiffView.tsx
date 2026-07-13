import { useT } from "./LocaleContext";
import { diffLines } from "./diff";

interface Props {
  filePath?: string;
  previous: string;
  next: string;
}

export function ContentDiffView({ filePath, previous, next }: Props) {
  const t = useT();
  const unchanged = previous === next;
  const lines = diffLines(previous, next);

  return (
    <>
      {filePath && (
        <p className="muted diff-path">
          <code>{filePath}</code>
        </p>
      )}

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
          <pre className="diff-pre">{previous || t.noDescription}</pre>
        </div>
        <div className="diff-col">
          <h4>{t.diffAfter}</h4>
          <pre className="diff-pre">{next || t.noDescription}</pre>
        </div>
      </div>
    </>
  );
}
