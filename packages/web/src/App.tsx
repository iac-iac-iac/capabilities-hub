import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  BookOpenText,
  Books,
  CheckCircle,
  FolderSimple,
  Funnel,
  GearSix,
  MagnifyingGlass,
  ShieldWarning,
  Translate,
  Warning,
} from "@phosphor-icons/react";
import {
  batchTranslateStream,
  fetchCapabilities,
  fetchTags,
  openInEditor,
  patchOverlay,
  rescan,
  translateCapability,
  updateDescription,
  type Capability,
  type CapabilitiesResponse,
  type DescriptionUpdateResult,
} from "./api";
import { DescriptionDiffModal } from "./DescriptionDiffModal";
import { AuditPanel } from "./AuditPanel";
import { HelpPanel } from "./HelpPanel";
import { OrganizePanel } from "./OrganizePanel";
import { useLocale, useT } from "./LocaleContext";
import type { Messages } from "./i18n";
import { SettingsPanel } from "./SettingsPanel";
import { Spinner } from "./Spinner";
import {
  TranslateProgressBanner,
  type BatchProgressState,
} from "./TranslateProgressBanner";

type KindFilter = "all" | Capability["kind"];
type ViewMode = "catalog" | "organize" | "audit" | "help";
type DetailTab = "description" | "prompt" | "tags" | "sources";

function kindLabel(kind: Capability["kind"], t: Messages): string {
  return t.kindLabel[kind] ?? kind;
}

function defaultPrompt(cap: Capability, t: Messages): string {
  if (cap.kind === "mcp-server") {
    return t.defaultPromptMcp(cap.name);
  }
  return t.defaultPromptSkill(cap.name);
}

function formatTags(tags: string[]): string {
  return tags.join(", ");
}

function parseTagsInput(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of input.split(",")) {
    const tag = part.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result;
}

export function App() {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [data, setData] = useState<CapabilitiesResponse | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [kind, setKind] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [noRuOnly, setNoRuOnly] = useState(false);
  const [tagFilter, setTagFilter] = useState("");
  const [allTags, setAllTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [ruText, setRuText] = useState("");
  const [enText, setEnText] = useState("");
  const [whenToUseText, setWhenToUseText] = useState("");
  const [promptTemplateText, setPromptTemplateText] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [translating, setTranslating] = useState(false);
  const [batchTranslating, setBatchTranslating] = useState(false);
  const [enPreview, setEnPreview] = useState<DescriptionUpdateResult | null>(null);
  const [enSaving, setEnSaving] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchProgressState | null>(
    null,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("catalog");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>("description");
  const filtersRef = useRef<HTMLDivElement>(null);

  const refreshTags = useCallback(async () => {
    try {
      const { tags } = await fetchTags();
      setAllTags(tags);
    } catch {
      /* ignore */
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCapabilities({
        kind,
        q: query,
        duplicates: duplicatesOnly,
        noRu: noRuOnly,
        tag: tagFilter || undefined,
      });
      setData(res);
      if (!selectedId && res.capabilities.length > 0) {
        setSelectedId(res.capabilities[0].id);
      }
      void refreshTags();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errLoad);
    } finally {
      setLoading(false);
    }
  }, [kind, query, duplicatesOnly, noRuOnly, tagFilter, selectedId, refreshTags, t.errLoad]);

  const refreshAfterApply = useCallback(async () => {
    const res = await fetchCapabilities({
      kind,
      q: query,
      duplicates: duplicatesOnly,
      noRu: noRuOnly,
      tag: tagFilter || undefined,
    });
    setData(res);
    await refreshTags();
  }, [kind, query, duplicatesOnly, noRuOnly, tagFilter, refreshTags]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = useMemo(
    () => data?.capabilities.find((c) => c.id === selectedId) ?? null,
    [data, selectedId],
  );

  useEffect(() => {
    if (selected) {
      setRuText(selected.overlay.customDescription ?? "");
      setEnText(selected.description ?? "");
      setWhenToUseText(selected.overlay.whenToUse ?? "");
      setPromptTemplateText(selected.overlay.promptTemplate ?? "");
      setTagsText(formatTags(selected.overlay.tags ?? []));
      setEnPreview(null);
      setDetailTab("description");
    }
  }, [selected]);

  useEffect(() => {
    if (!filtersOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (
        filtersRef.current &&
        !filtersRef.current.contains(e.target as Node)
      ) {
        setFiltersOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFiltersOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filtersOpen]);

  const activeFilterCount =
    (duplicatesOnly ? 1 : 0) + (noRuOnly ? 1 : 0) + (tagFilter ? 1 : 0);

  function clearSecondaryFilters() {
    setDuplicatesOnly(false);
    setNoRuOnly(false);
    setTagFilter("");
  }

  function clearAllFilters() {
    setQuery("");
    clearSecondaryFilters();
    setFiltersOpen(false);
  }

  function kindTabCount(k: KindFilter): number {
    if (!data) return 0;
    if (k === "all") return data.summary.totalCapabilities;
    return data.summary.byKind[k] ?? 0;
  }

  function kindTabLabel(k: KindFilter): string {
    if (k === "all") return t.all;
    if (k === "skill") return t.skills;
    if (k === "mcp-server") return t.mcp;
    if (k === "rule") return t.rules;
    return t.builtin;
  }

  async function handleRescan() {
    setScanning(true);
    setError(null);
    try {
      await rescan();
      await load();
      setMessage(t.scanDone);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errScan);
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveRu() {
    if (!selected) return;
    try {
      const updated = await patchOverlay(selected.id, {
        customDescription: ruText,
        customDescriptionSource: selected.overlay.customDescriptionSource === "ai"
          ? "ai-edited"
          : "manual",
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      setMessage(t.ruSaved);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errSave);
    }
  }

  async function handleBatchTranslate() {
    setBatchTranslating(true);
    setError(null);
    setMessage(null);
    setBatchProgress({
      current: 0,
      total: 0,
      name: "…",
      translated: 0,
      failed: 0,
    });
    try {
      const result = await batchTranslateStream({ force: false }, (ev) => {
        if (ev.type === "start" && ev.total !== undefined) {
          setBatchProgress((prev) =>
            prev
              ? { ...prev, total: ev.total!, name: t.batchStarting }
              : null,
          );
        }
        if (ev.type === "progress") {
          setBatchProgress({
            current: ev.current ?? 0,
            total: ev.total ?? 0,
            name: ev.name ?? "",
            translated: ev.translated ?? 0,
            failed: ev.failed ?? 0,
            currentId: ev.id,
          });
        }
      });
      setMessage(t.batchDone(result.translated, result.failed.length));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errBatchTranslate);
    } finally {
      setBatchTranslating(false);
      setBatchProgress(null);
    }
  }

  async function handleTranslate() {
    if (!selected) return;
    setTranslating(true);
    setError(null);
    try {
      const updated = await translateCapability(selected.id);
      setRuText(updated.overlay.customDescription ?? "");
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      setMessage(t.translateDone);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errTranslate);
    } finally {
      setTranslating(false);
    }
  }

  async function handlePreviewEn() {
    if (!selected) return;
    setError(null);
    try {
      const { result } = await updateDescription(selected.id, enText, true);
      setEnPreview(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errPreview);
    }
  }

  async function handleConfirmEn() {
    if (!selected || !enPreview) return;
    setEnSaving(true);
    setError(null);
    try {
      const { result, capability } = await updateDescription(
        selected.id,
        enText,
        false,
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === capability.id ? capability : c,
              ),
            }
          : prev,
      );
      setEnPreview(null);
      setMessage(t.enSaved(result.backupPath));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errSave);
    } finally {
      setEnSaving(false);
    }
  }

  async function handleSavePrompt() {
    if (!selected) return;
    try {
      const updated = await patchOverlay(selected.id, {
        whenToUse: whenToUseText.trim() || undefined,
        promptTemplate: promptTemplateText.trim() || undefined,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      setMessage(t.promptSaved);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errSave);
    }
  }

  async function handleSaveTags() {
    if (!selected) return;
    try {
      const tags = parseTagsInput(tagsText);
      const updated = await patchOverlay(selected.id, { tags });
      setTagsText(formatTags(tags));
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      await refreshTags();
      setMessage(t.tagsSaved);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errSave);
    }
  }

  async function handleSettingsSaved(options?: { workspaceChanged?: boolean }) {
    if (options?.workspaceChanged) {
      setScanning(true);
      setError(null);
      try {
        await rescan();
        await load();
        setMessage(t.workspaceRescan);
      } catch (e) {
        setError(e instanceof Error ? e.message : t.errRescan);
      } finally {
        setScanning(false);
      }
    }
  }

  async function handleToggleUnused() {
    if (!selected) return;
    const updated = await patchOverlay(selected.id, {
      markedUnused: !selected.overlay.markedUnused,
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            capabilities: prev.capabilities.map((c) =>
              c.id === updated.id ? updated : c,
            ),
          }
        : prev,
    );
  }

  function copyPrompt() {
    if (!selected) return;
    const text =
      promptTemplateText.trim() ||
      selected.overlay.promptTemplate ||
      defaultPrompt(selected, t);
    void navigator.clipboard.writeText(text);
    setMessage(t.copied);
  }

  async function handleOpenInEditor(filePath: string) {
    try {
      await openInEditor(filePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.openInEditorFailed);
    }
  }

  function handleGoToCapability(id: string) {
    setViewMode("catalog");
    setSelectedId(id);
    setError(null);
    setMessage(null);
  }

  async function handleAuditTranslateRu(id: string) {
    try {
      const updated = await translateCapability(id);
      setData((prev) =>
        prev
          ? {
              ...prev,
              capabilities: prev.capabilities.map((c) =>
                c.id === updated.id ? updated : c,
              ),
            }
          : prev,
      );
      if (selectedId === id) {
        setRuText(updated.overlay.customDescription ?? "");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errTranslate);
      throw e;
    }
  }

  const dupCount = data?.summary.duplicateGroups ?? 0;

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <h1 className="brand-mark">{t.title}</h1>
          <p className="muted brand-sub">{t.subtitle}</p>
        </div>
        <div className="header-actions">
          <div
            className="locale-pill"
            role="group"
            aria-label={t.uiLanguage}
          >
            <button
              type="button"
              className={locale === "ru" ? "locale-opt active" : "locale-opt"}
              aria-pressed={locale === "ru"}
              onClick={() => setLocale("ru")}
            >
              RU
            </button>
            <button
              type="button"
              className={locale === "en" ? "locale-opt active" : "locale-opt"}
              aria-pressed={locale === "en"}
              onClick={() => setLocale("en")}
            >
              EN
            </button>
          </div>
          <nav className="view-nav" aria-label="Views">
            <button
              type="button"
              className={viewMode === "catalog" ? "btn active" : "btn"}
              aria-current={viewMode === "catalog" ? "page" : undefined}
              onClick={() => {
                setViewMode("catalog");
                setError(null);
                setMessage(null);
              }}
            >
              <Books className="btn-icon" size={16} weight="regular" aria-hidden />
              {t.backToCatalog}
            </button>
            <button
              type="button"
              className={viewMode === "organize" ? "btn active" : "btn"}
              aria-current={viewMode === "organize" ? "page" : undefined}
              onClick={() => {
                setViewMode("organize");
                setError(null);
                setMessage(null);
              }}
            >
              <FolderSimple className="btn-icon" size={16} weight="regular" aria-hidden />
              {t.organize}
            </button>
            <button
              type="button"
              className={viewMode === "audit" ? "btn active" : "btn"}
              aria-current={viewMode === "audit" ? "page" : undefined}
              onClick={() => {
                setViewMode("audit");
                setError(null);
                setMessage(null);
              }}
            >
              <ShieldWarning className="btn-icon" size={16} weight="regular" aria-hidden />
              {t.audit}
            </button>
            <button
              type="button"
              className={viewMode === "help" ? "btn active" : "btn"}
              aria-current={viewMode === "help" ? "page" : undefined}
              onClick={() => {
                setViewMode("help");
                setError(null);
                setMessage(null);
              }}
            >
              <BookOpenText className="btn-icon" size={16} weight="regular" aria-hidden />
              {t.help}
            </button>
          </nav>
          <button
            type="button"
            className="btn"
            onClick={() => setSettingsOpen(true)}
          >
            <GearSix className="btn-icon" size={16} weight="regular" aria-hidden />
            {t.settings}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void handleBatchTranslate()}
            disabled={batchTranslating || scanning || translating}
          >
            {batchTranslating ? (
              <Spinner size={14} />
            ) : (
              <Translate className="btn-icon" size={16} weight="regular" aria-hidden />
            )}
            {batchTranslating ? t.translating : t.translateAll}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void handleRescan()}
            disabled={scanning || batchTranslating || translating}
          >
            {scanning ? (
              <Spinner size={14} />
            ) : (
              <ArrowsClockwise className="btn-icon" size={16} weight="regular" aria-hidden />
            )}
            {scanning ? t.scanning : t.rescan}
          </button>
        </div>
      </header>

      {dupCount > 0 && (
        <div className="banner" role="status">
          <Warning className="banner-icon" size={18} weight="fill" aria-hidden />
          <span>{t.duplicateBanner(dupCount)}</span>
        </div>
      )}

      <TranslateProgressBanner batch={batchProgress} single={translating} />

      {(error || message) && viewMode === "catalog" && (
        <div
          className={error ? "alert error" : "alert success"}
          role={error ? "alert" : "status"}
        >
          {error ? (
            <Warning className="alert-icon" size={18} weight="fill" aria-hidden />
          ) : (
            <CheckCircle className="alert-icon" size={18} weight="fill" aria-hidden />
          )}
          <span>{error ?? message}</span>
        </div>
      )}

      {viewMode === "organize" ? (
        <OrganizePanel onApplied={refreshAfterApply} />
      ) : viewMode === "audit" ? (
        <AuditPanel
          onGoToCapability={handleGoToCapability}
          onTranslateRu={handleAuditTranslateRu}
          onOpenInEditor={(path) => void handleOpenInEditor(path)}
        />
      ) : viewMode === "help" ? (
        <HelpPanel />
      ) : (
        <>
      <div className="toolbar">
        <div className="search-field">
          <MagnifyingGlass
            className="search-icon"
            size={16}
            weight="regular"
            aria-hidden
          />
          <label className="sr-only" htmlFor="catalog-search">
            {t.search}
          </label>
          <input
            id="catalog-search"
            className="search"
            type="search"
            placeholder={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="tabs" role="tablist" aria-label={t.all}>
          {(["all", "skill", "mcp-server", "rule", "builtin-skill"] as const).map(
            (k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                className={kind === k ? "tab active" : "tab"}
                onClick={() => setKind(k)}
              >
                <span>{kindTabLabel(k)}</span>
                <span className="tab-count">{kindTabCount(k)}</span>
              </button>
            ),
          )}
        </div>
        <div className="filters-wrap" ref={filtersRef}>
          <button
            type="button"
            className={
              filtersOpen || activeFilterCount > 0
                ? "btn filters-trigger active"
                : "btn filters-trigger"
            }
            aria-expanded={filtersOpen}
            aria-haspopup="dialog"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Funnel className="btn-icon" size={16} weight="regular" aria-hidden />
            {t.filters}
            {activeFilterCount > 0 && (
              <span className="filters-badge">{t.filtersActive(activeFilterCount)}</span>
            )}
          </button>
          {filtersOpen && (
            <div className="filters-popover" role="dialog" aria-label={t.filters}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={duplicatesOnly}
                  onChange={(e) => setDuplicatesOnly(e.target.checked)}
                />
                {t.duplicatesOnly}
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={noRuOnly}
                  onChange={(e) => setNoRuOnly(e.target.checked)}
                />
                {t.noRuOnly}
              </label>
              {allTags.length > 0 && (
                <label className="field tag-filter-field">
                  <span className="muted">{t.filterByTag}</span>
                  <select
                    className="select"
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                  >
                    <option value="">{t.allTags}</option>
                    {allTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {tag}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={clearSecondaryFilters}
                >
                  {t.clearFilters}
                </button>
              )}
            </div>
          )}
        </div>
        {data && (
          <span className="muted toolbar-total">
            {t.total(data.capabilities.length)}
          </span>
        )}
      </div>

      <div className="layout">
        <aside className="list" aria-busy={loading || undefined}>
          {loading && (
            <div className="list-loading" aria-live="polite">
              <div className="list-skeleton" aria-hidden>
                <div className="skeleton-row" />
                <div className="skeleton-row" />
                <div className="skeleton-row" />
                <div className="skeleton-row" />
              </div>
              <span className="sr-only">{t.listLoading}</span>
            </div>
          )}
          {!loading && data?.capabilities.length === 0 && (
            <div className="list-empty">
              <MagnifyingGlass size={28} weight="regular" aria-hidden />
              <p className="list-empty-title">{t.emptyFiltered}</p>
              <p className="muted">{t.emptyFilteredHint}</p>
              {(query || activeFilterCount > 0) && (
                <button
                  type="button"
                  className="btn"
                  onClick={clearAllFilters}
                >
                  {t.clearFilters}
                </button>
              )}
            </div>
          )}
          {!loading &&
            data?.capabilities.map((cap) => (
              <button
                key={cap.id}
                type="button"
                className={[
                  "list-item",
                  selectedId === cap.id ? "active" : "",
                  batchProgress?.currentId === cap.id ? "translating" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => setSelectedId(cap.id)}
              >
                <div className="list-item-top">
                  <strong>{cap.name}</strong>
                  <span className="badge">{kindLabel(cap.kind, t)}</span>
                </div>
                <div className="list-item-meta">
                  {cap.dedup?.isDuplicate && (
                    <span className="badge warn">
                      {t.copies(cap.dedup.duplicateCount)}
                    </span>
                  )}
                  {cap.dedup?.collision && (
                    <span className="badge danger">{t.collision}</span>
                  )}
                  {cap.overlay.markedUnused && (
                    <span className="badge muted">unused</span>
                  )}
                  {batchProgress?.currentId === cap.id && (
                    <span className="badge accent">
                      <Spinner size={10} /> RU
                    </span>
                  )}
                  {cap.overlay.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="badge tag">
                      {tag}
                    </span>
                  ))}
                </div>
                <p className="list-desc">
                  {cap.overlay.customDescription ||
                    cap.description?.slice(0, 80) ||
                    t.noDescription}
                </p>
              </button>
            ))}
        </aside>

        <main className="detail">
          {!selected && (
            <p className="muted detail-empty">
              {data?.capabilities.length === 0 ? t.emptyFiltered : t.selectItem}
            </p>
          )}
          {selected && (
            <>
              <div className="detail-header">
                <h2>{selected.name}</h2>
                <span className="badge">{kindLabel(selected.kind, t)}</span>
                {selected.dedup?.isDuplicate && (
                  <span className="badge warn">
                    {t.copies(selected.dedup.duplicateCount)}
                  </span>
                )}
              </div>

              <div
                className="detail-tabs"
                role="tablist"
                aria-label={selected.name}
              >
                {(
                  [
                    ["description", t.detailTabDescription],
                    ["prompt", t.detailTabPrompt],
                    ["tags", t.tags],
                    ["sources", t.sources],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={detailTab === id}
                    className={detailTab === id ? "tab active" : "tab"}
                    onClick={() => setDetailTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {detailTab === "description" && (
                <>
                  <section className={`panel${translating ? " panel-loading" : ""}`}>
                    <h3>{t.forYou}</h3>
                    {translating && (
                      <div className="panel-overlay">
                        <Spinner size={24} />
                      </div>
                    )}
                    <textarea
                      className="textarea"
                      rows={5}
                      value={ruText}
                      onChange={(e) => setRuText(e.target.value)}
                      placeholder={t.ruPlaceholder}
                      disabled={translating}
                    />
                    <div className="actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => void handleTranslate()}
                        disabled={
                          translating ||
                          batchTranslating ||
                          !selected.description
                        }
                      >
                        {translating && <Spinner size={14} />}
                        {translating ? t.translating : t.translateAi}
                      </button>
                      <button
                        type="button"
                        className="btn primary"
                        onClick={() => void handleSaveRu()}
                      >
                        {t.saveRu}
                      </button>
                    </div>
                  </section>

                  {(selected.kind === "skill" ||
                    selected.kind === "builtin-skill") && (
                    <section className="panel">
                      <h3>{t.forAgent}</h3>
                      <textarea
                        className="textarea"
                        rows={5}
                        value={enText}
                        onChange={(e) => setEnText(e.target.value)}
                        disabled={!selected.primarySource.writable}
                        placeholder={t.noDescription}
                      />
                      {selected.primarySource.writable ? (
                        <div className="actions">
                          <button
                            type="button"
                            className="btn primary"
                            onClick={() => void handlePreviewEn()}
                          >
                            {t.previewEn}
                          </button>
                        </div>
                      ) : (
                        <p className="muted">{t.readOnly}</p>
                      )}
                    </section>
                  )}
                </>
              )}

              {detailTab === "prompt" && (
                <section className="panel">
                  <h3>{t.whenToUse}</h3>
                  <p className="muted field-hint">{t.whenToUseHint}</p>
                  <textarea
                    className="textarea"
                    rows={3}
                    value={whenToUseText}
                    onChange={(e) => setWhenToUseText(e.target.value)}
                    placeholder={t.whenToUsePlaceholder}
                  />
                  <h3>{t.promptTemplate}</h3>
                  <p className="muted field-hint">{t.promptTemplateHint}</p>
                  <textarea
                    className="textarea"
                    rows={4}
                    value={promptTemplateText}
                    onChange={(e) => setPromptTemplateText(e.target.value)}
                    placeholder={defaultPrompt(selected, t)}
                  />
                  <div className="actions">
                    <button type="button" className="btn" onClick={copyPrompt}>
                      {t.promptCopy}
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => void handleSavePrompt()}
                    >
                      {t.savePrompt}
                    </button>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!selected.overlay.markedUnused}
                        onChange={() => void handleToggleUnused()}
                      />
                      {t.markedUnused}
                    </label>
                  </div>
                </section>
              )}

              {detailTab === "tags" && (
                <section className="panel">
                  <h3>{t.tags}</h3>
                  <p className="muted field-hint">{t.tagsHint}</p>
                  <input
                    className="input"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder={t.tagsPlaceholder}
                  />
                  {parseTagsInput(tagsText).length > 0 && (
                    <div className="tag-chips">
                      {parseTagsInput(tagsText).map((tag) => (
                        <span key={tag} className="badge tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="actions">
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => void handleSaveTags()}
                    >
                      {t.saveTags}
                    </button>
                  </div>
                </section>
              )}

              {detailTab === "sources" && (
                <>
                  <section className="panel">
                    <h3>{t.sources}</h3>
                    <ul className="sources">
                      {selected.sources.map((s) => (
                        <li key={s.path} className="source-row">
                          <span className="source-path">
                            <code>[{s.root}]</code> {s.path}
                            {!s.writable && (
                              <span className="badge muted"> {t.readOnly}</span>
                            )}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleOpenInEditor(s.path)}
                          >
                            {t.openInEditor}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {selected.mcp && (
                    <section className="panel">
                      <h3>{t.envKeys}</h3>
                      <ul className="sources">
                        {selected.mcp.envKeys.map((key) => (
                          <li key={key}>
                            <code>{key}</code> = {selected.mcp!.envMasked[key]}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>
        </>
      )}

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(opts) => void handleSettingsSaved(opts)}
      />

      {enPreview && (
        <DescriptionDiffModal
          result={enPreview}
          saving={enSaving}
          onClose={() => setEnPreview(null)}
          onConfirm={() => void handleConfirmEn()}
        />
      )}
    </div>
  );
}
