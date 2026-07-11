import { Spinner } from "./Spinner";
import { useT } from "./LocaleContext";

export interface BatchProgressState {
  current: number;
  total: number;
  name: string;
  translated: number;
  failed: number;
  currentId?: string;
}

interface TranslateProgressBannerProps {
  batch: BatchProgressState | null;
  single?: boolean;
}

export function TranslateProgressBanner({
  batch,
  single,
}: TranslateProgressBannerProps) {
  const t = useT();
  if (!batch && !single) return null;

  if (single) {
    return (
      <div className="progress-banner" role="status">
        <Spinner size={18} />
        <span>{t.translatingSingle}</span>
      </div>
    );
  }

  if (!batch) return null;

  const pct =
    batch.total > 0 ? Math.round((batch.current / batch.total) * 100) : 0;

  return (
    <div className="progress-banner batch" role="status" aria-live="polite">
      <div className="progress-banner-top">
        <Spinner size={18} />
        <div className="progress-banner-text">
          <strong>{t.batchTranslating(batch.current, batch.total)}</strong>
          <span className="muted">{batch.name}</span>
        </div>
        <span className="progress-stats">
          ✓ {batch.translated}
          {batch.failed > 0 && ` · ✗ ${batch.failed}`}
        </span>
      </div>
      <div className="progress-bar-track">
        <div className="progress-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small progress-hint">{t.batchHint}</p>
    </div>
  );
}
