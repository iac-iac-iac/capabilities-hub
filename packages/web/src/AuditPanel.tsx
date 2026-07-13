import { useCallback, useEffect, useState } from "react";
import { ArrowsClockwise } from "@phosphor-icons/react";
import {
  fetchAudit,
  type AuditFinding,
  type AuditResult,
  type AuditRuleId,
} from "./api";
import { useT } from "./LocaleContext";
import type { Messages } from "./i18n";
import { Spinner } from "./Spinner";

interface AuditPanelProps {
  onGoToCapability: (id: string) => void;
  onTranslateRu: (id: string) => Promise<void>;
  onOpenInEditor: (path: string) => void;
}

function ruleLabel(ruleId: AuditRuleId, t: Messages): string {
  switch (ruleId) {
    case "collision":
      return t.auditRuleCollision;
    case "duplicate":
      return t.auditRuleDuplicate;
    case "missing_ru":
      return t.auditRuleMissingRu;
    case "missing_en":
      return t.auditRuleMissingEn;
    case "missing_when_to_use":
      return t.auditRuleMissingWhenToUse;
    case "marked_unused":
      return t.auditRuleMarkedUnused;
    case "organize_hint":
      return t.auditRuleOrganizeHint;
    default:
      return ruleId;
  }
}

export function AuditPanel({
  onGoToCapability,
  onTranslateRu,
  onOpenInEditor,
}: AuditPanelProps) {
  const t = useT();
  const [result, setResult] = useState<AuditResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAudit();
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errAudit);
    } finally {
      setLoading(false);
    }
  }, [t.errAudit]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleTranslate(id: string) {
    setTranslatingId(id);
    try {
      await onTranslateRu(id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errTranslate);
    } finally {
      setTranslatingId(null);
    }
  }

  function renderActions(row: AuditFinding) {
    return (
      <div className="audit-row-actions">
        <button
          type="button"
          className="btn"
          onClick={() => onGoToCapability(row.capabilityId)}
        >
          {t.auditGoTo}
        </button>
        {row.ruleId === "missing_ru" && (
          <button
            type="button"
            className="btn"
            disabled={translatingId === row.capabilityId}
            onClick={() => void handleTranslate(row.capabilityId)}
          >
            {translatingId === row.capabilityId && <Spinner size={14} />}
            {t.auditTranslateRu}
          </button>
        )}
        {row.filePath && row.writable && row.ruleId === "missing_en" && (
          <button
            type="button"
            className="btn"
            onClick={() => onOpenInEditor(row.filePath!)}
          >
            {t.openInEditor}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="audit-panel">
      <div className="organize-header">
        <div>
          <h2>{t.auditTitle}</h2>
          {result?.organizeGeneratedAt && (
            <p className="muted">{t.auditOrganizeHints}</p>
          )}
        </div>
        <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
          {loading ? (
            <Spinner size={14} />
          ) : (
            <ArrowsClockwise className="btn-icon" size={16} weight="regular" aria-hidden />
          )}
          {t.auditRefresh}
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      {loading ? (
        <div className="organize-loading">
          <Spinner size={22} />
          <span className="muted">{t.auditLoading}</span>
        </div>
      ) : !result ? null : (
        <>
          <div className="audit-counters">
            <span className="badge severity-error">
              {t.auditError}: {result.counts.error}
            </span>
            <span className="badge severity-warning">
              {t.auditWarning}: {result.counts.warning}
            </span>
            <span className="badge severity-info">
              {t.auditInfo}: {result.counts.info}
            </span>
          </div>

          {result.findings.length === 0 ? (
            <p className="muted organize-empty">{t.auditEmpty}</p>
          ) : (
            <table className="organize-table audit-table">
              <thead>
                <tr>
                  <th>{t.organizeCapability}</th>
                  <th>{t.audit}</th>
                  <th>{t.auditMessage}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {result.findings.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="organize-name">{row.capabilityName}</span>
                    </td>
                    <td>
                      <span className={`badge severity-${row.severity}`}>
                        {ruleLabel(row.ruleId, t)}
                      </span>
                    </td>
                    <td className="muted">{row.message}</td>
                    <td className="organize-actions-cell">{renderActions(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
