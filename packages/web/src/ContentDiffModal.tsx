import { ContentDiffView } from "./ContentDiffView";
import { useT } from "./LocaleContext";

interface Props {
  title: string;
  filePath: string;
  previous: string;
  next: string;
  onClose: () => void;
  onConfirm?: () => void;
  saving?: boolean;
  confirmLabel?: string;
}

export function ContentDiffModal({
  title,
  filePath,
  previous,
  next,
  onClose,
  onConfirm,
  saving = false,
  confirmLabel,
}: Props) {
  const t = useT();
  const unchanged = previous === next;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal modal-wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="diff-title"
      >
        <div className="modal-header">
          <h2 id="diff-title">{title}</h2>
          <button type="button" className="btn" onClick={onClose}>
            {t.diffCancel}
          </button>
        </div>

        <ContentDiffView filePath={filePath} previous={previous} next={next} />

        <div className="actions diff-actions">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            {t.diffCancel}
          </button>
          {onConfirm && !unchanged && (
            <button
              type="button"
              className="btn primary"
              onClick={onConfirm}
              disabled={saving}
            >
              {saving ? t.saving : (confirmLabel ?? t.diffConfirm)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
