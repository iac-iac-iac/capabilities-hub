import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  MagicWand,
  Path,
} from "@phosphor-icons/react";
import {
  applyOrganizeTags,
  fetchConfig,
  fetchOrganizeCache,
  organizeCatalogStream,
  type OrganizeCacheFile,
  type OrganizeResult,
  type TagSuggestion,
} from "./api";
import { useLocale, useT } from "./LocaleContext";
import {
  RouterWizardModal,
  type RouterSource,
} from "./RouterWizardModal";
import { SaveProfileModal } from "./SaveProfileModal";
import { Spinner } from "./Spinner";

interface OrganizePanelProps {
  onApplied: () => Promise<void>;
}

type OrganizeGroup = OrganizeResult["groups"][number];

interface WizardState {
  open: boolean;
  source: RouterSource;
  capabilityIds?: string[];
}

type OrganizePhase = "preparing" | "ai" | "saving" | "cached" | null;

function formatDate(iso: string, locale: string): string {
  try {
    return new Date(iso).toLocaleString(locale === "ru" ? "ru-RU" : "en-US");
  } catch {
    return iso;
  }
}

export function OrganizePanel({ onApplied }: OrganizePanelProps) {
  const t = useT();
  const { locale } = useLocale();
  const [cache, setCache] = useState<OrganizeCacheFile | null>(null);
  const [workspace, setWorkspace] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [organizing, setOrganizing] = useState(false);
  const [organizePhase, setOrganizePhase] = useState<OrganizePhase>(null);
  const organizeAbortRef = useRef<AbortController | null>(null);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [wizard, setWizard] = useState<WizardState>({
    open: false,
    source: "manual",
  });
  const [saveProfileGroup, setSaveProfileGroup] = useState<OrganizeGroup | null>(
    null,
  );

  const suggestions = cache?.result.tagSuggestions ?? [];
  const routerCandidates = cache?.result.routerCandidates ?? [];
  const groups = cache?.result.groups ?? [];

  const summaryText = useMemo(() => {
    if (!cache) return "";
    return locale === "ru"
      ? cache.result.summaryRu
      : cache.result.summaryEn;
  }, [cache, locale]);

  const loadCache = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { cache: data } = await fetchOrganizeCache();
      setCache(data);
      setSelected(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errOrganize);
    } finally {
      setLoading(false);
    }
  }, [t.errOrganize]);

  useEffect(() => {
    void loadCache();
    void fetchConfig()
      .then((cfg) => setWorkspace(cfg.workspace))
      .catch(() => {
        /* workspace is optional for organize */
      });
    return () => {
      organizeAbortRef.current?.abort();
    };
  }, [loadCache]);

  const allSelected = useMemo(
    () => suggestions.length > 0 && selected.size === suggestions.length,
    [suggestions.length, selected.size],
  );

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(suggestions.map((s) => s.id)));
    }
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openWizard(source: RouterSource, capabilityIds?: string[]) {
    setWizard({ open: true, source, capabilityIds });
  }

  async function handleOrganize(force: boolean) {
    organizeAbortRef.current?.abort();
    const controller = new AbortController();
    organizeAbortRef.current = controller;

    setOrganizing(true);
    setOrganizePhase(null);
    setError(null);
    setMessage(null);
    try {
      await organizeCatalogStream(
        {
          force,
          locale,
          ...(workspace ? { workspace } : {}),
        },
        (ev) => {
          if (ev.type === "progress" && ev.phase) {
            setOrganizePhase(ev.phase);
          }
        },
        controller.signal,
      );
      const { cache: data } = await fetchOrganizeCache();
      setCache(data);
      setSelected(new Set());
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setError(e instanceof Error ? e.message : t.errOrganize);
    } finally {
      setOrganizing(false);
      setOrganizePhase(null);
      if (organizeAbortRef.current === controller) {
        organizeAbortRef.current = null;
      }
    }
  }

  function organizeStatusLabel(): string {
    if (!organizing) return "";
    if (organizePhase === "preparing") return t.organizePhasePreparing;
    if (organizePhase === "ai") return t.organizePhaseAi;
    if (organizePhase === "saving") return t.organizePhaseSaving;
    if (organizePhase === "cached") return t.organizePhaseCached;
    return t.organizeRunning;
  }

  async function handleApply() {
    const items = suggestions
      .filter((s) => selected.has(s.id))
      .map((s) => ({ id: s.id, tags: s.suggestedTags }));

    if (items.length === 0) return;

    setApplying(true);
    setError(null);
    setMessage(null);
    try {
      const result = await applyOrganizeTags(items);
      await onApplied();
      await loadCache();
      setMessage(t.organizeTagsApplied(result.applied));
      setSelected(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errApplyTags);
    } finally {
      setApplying(false);
    }
  }

  function confidenceLabel(confidence: TagSuggestion["confidence"]): string {
    if (confidence === "high") return t.organizeConfidenceHigh;
    if (confidence === "medium") return t.organizeConfidenceMedium;
    return t.organizeConfidenceLow;
  }

  return (
    <div className="organize-panel">
      <div className="organize-header">
        <div>
          <h2>{t.organize}</h2>
          {cache && (
            <p className="muted">
              {t.organizeGeneratedAt(formatDate(cache.result.generatedAt, locale))}
            </p>
          )}
        </div>
        <div className="organize-actions">
          <button
            type="button"
            className="btn"
            onClick={() => openWizard("manual")}
            disabled={organizing || applying}
          >
            <Path className="btn-icon" size={16} weight="regular" aria-hidden />
            {t.routerNew}
          </button>
          {cache ? (
            <button
              type="button"
              className="btn"
              onClick={() => void handleOrganize(true)}
              disabled={organizing || applying}
            >
              {organizing ? (
                <Spinner size={14} />
              ) : (
                <ArrowsClockwise className="btn-icon" size={16} weight="regular" aria-hidden />
              )}
              {organizing ? organizeStatusLabel() : t.organizeRefresh}
            </button>
          ) : (
            <button
              type="button"
              className="btn primary"
              onClick={() => void handleOrganize(false)}
              disabled={organizing || applying}
            >
              {organizing ? (
                <Spinner size={14} />
              ) : (
                <MagicWand className="btn-icon" size={16} weight="regular" aria-hidden />
              )}
              {organizing ? organizeStatusLabel() : t.organizeRun}
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert success">{message}</div>}

      {loading ? (
        <div className="organize-loading">
          <Spinner size={22} />
          <span className="muted">{t.loading}</span>
        </div>
      ) : !cache ? (
        <p className="muted organize-empty">{t.organizeNoCache}</p>
      ) : (
        <>
          {summaryText && (
            <section className="organize-section">
              <h3>{t.organizeSummary}</h3>
              <p className="organize-summary">{summaryText}</p>
            </section>
          )}

          {routerCandidates.length > 0 && (
            <section className="organize-section">
              <div className="organize-section-header">
                <h3>{t.routerCandidates}</h3>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() =>
                    openWizard(
                      "candidates",
                      routerCandidates.map((c) => c.id),
                    )
                  }
                >
                  {t.routerGenerate}
                </button>
              </div>
              <table className="organize-table">
                <thead>
                  <tr>
                    <th>{t.organizeCapability}</th>
                    <th>{t.whenToUse}</th>
                  </tr>
                </thead>
                <tbody>
                  {routerCandidates.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <span className="organize-name">{row.name}</span>
                      </td>
                      <td className="muted">{row.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {groups.length > 0 && (
            <section className="organize-section">
              <h3>{t.routerGroups}</h3>
              <table className="organize-table">
                <thead>
                  <tr>
                    <th>{t.routerGroups}</th>
                    <th>{t.tags}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group, i) => (
                    <tr key={`${group.tag}-${i}`}>
                      <td>
                        <span className="organize-name">{group.label}</span>
                        <span className="muted">
                          {" "}
                          ({group.capabilityIds.length})
                        </span>
                      </td>
                      <td>
                        <span className="badge tag">{group.tag}</span>
                      </td>
                      <td className="organize-actions-cell">
                        <div className="organize-row-actions">
                          <button
                            type="button"
                            className="btn"
                            onClick={() =>
                              openWizard("group", [...group.capabilityIds])
                            }
                          >
                            {t.routerGenerateForGroup}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setSaveProfileGroup(group)}
                          >
                            {t.profileSave}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="organize-section">
            <h3>{t.organizeSuggestedTags}</h3>
            {suggestions.length === 0 ? (
              <p className="muted organize-empty">{t.organizeNoSuggestions}</p>
            ) : (
              <>
                <div className="organize-toolbar">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                    />
                    {t.organizeSelectAll}
                  </label>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => void handleApply()}
                    disabled={applying || organizing || selected.size === 0}
                  >
                    {applying && <Spinner size={14} />}
                    {applying ? t.organizeApplying : t.organizeApplySelected}
                    {selected.size > 0 ? ` (${selected.size})` : ""}
                  </button>
                </div>

                <table className="organize-table">
                  <thead>
                    <tr>
                      <th className="organize-col-check" />
                      <th>{t.organizeCapability}</th>
                      <th>{t.organizeSuggestedTags}</th>
                      <th>{t.organizeConfidence}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestions.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(row.id)}
                            onChange={() => toggleOne(row.id)}
                          />
                        </td>
                        <td>
                          <span className="organize-name">{row.name}</span>
                        </td>
                        <td>
                          <div className="organize-tag-list">
                            {row.suggestedTags.map((tag) => (
                              <span key={tag} className="badge tag">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge confidence-${row.confidence}`}
                          >
                            {confidenceLabel(row.confidence)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </section>
        </>
      )}

      <RouterWizardModal
        open={wizard.open}
        onClose={() => setWizard((w) => ({ ...w, open: false }))}
        workspace={workspace}
        organizeCache={cache}
        initialSource={wizard.source}
        initialCapabilityIds={wizard.capabilityIds}
      />

      {saveProfileGroup && (
        <SaveProfileModal
          group={saveProfileGroup}
          open={Boolean(saveProfileGroup)}
          onClose={() => setSaveProfileGroup(null)}
          onSaved={(profileId) => {
            setMessage(t.profileSaved(profileId));
            setSaveProfileGroup(null);
          }}
        />
      )}
    </div>
  );
}
