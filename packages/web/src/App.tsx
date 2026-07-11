import { useCallback, useEffect, useMemo, useState } from "react";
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
import { useT } from "./LocaleContext";
import type { Messages } from "./i18n";
import { SettingsPanel } from "./SettingsPanel";
import { Spinner } from "./Spinner";
import {
  TranslateProgressBanner,
  type BatchProgressState,
} from "./TranslateProgressBanner";

type KindFilter = "all" | Capability["kind"];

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
    }
  }, [selected]);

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

  const dupCount = data?.summary.duplicateGroups ?? 0;

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>{t.title}</h1>
          <p className="muted">{t.subtitle}</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setSettingsOpen(true)}
          >
            {t.settings}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void handleBatchTranslate()}
            disabled={batchTranslating || scanning || translating}
          >
            {batchTranslating && <Spinner size={14} />}
            {batchTranslating ? t.translating : t.translateAll}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void handleRescan()}
            disabled={scanning || batchTranslating || translating}
          >
            {scanning && <Spinner size={14} />}
            {scanning ? t.scanning : t.rescan}
          </button>
        </div>
      </header>

      {dupCount > 0 && (
        <div className="banner">{t.duplicateBanner(dupCount)}</div>
      )}

      <TranslateProgressBanner batch={batchProgress} single={translating} />

      {(error || message) && (
        <div className={error ? "alert error" : "alert success"}>
          {error ?? message}
        </div>
      )}

      <div className="toolbar">
        <input
          className="search"
          placeholder={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="tabs">
          {(["all", "skill", "mcp-server", "rule", "builtin-skill"] as const).map(
            (k) => (
              <button
                key={k}
                type="button"
                className={kind === k ? "tab active" : "tab"}
                onClick={() => setKind(k)}
              >
                {k === "all"
                  ? t.all
                  : k === "skill"
                    ? t.skills
                    : k === "mcp-server"
                      ? t.mcp
                      : k === "rule"
                        ? t.rules
                        : t.builtin}
              </button>
            ),
          )}
        </div>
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
          <label className="tag-filter">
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
        {data && <span className="muted">{t.total(data.capabilities.length)}</span>}
      </div>

      <div className="layout">
        <aside className="list">
          {loading && (
            <div className="list-loading">
              <Spinner size={22} />
              <span className="muted">{t.listLoading}</span>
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
          {!selected && <p className="muted">{t.selectItem}</p>}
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
                    disabled={translating || batchTranslating || !selected.description}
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

              {(selected.kind === "skill" || selected.kind === "builtin-skill") && (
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
                  rows={3}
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
        </main>
      </div>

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
