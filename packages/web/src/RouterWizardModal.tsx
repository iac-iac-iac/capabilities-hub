import { useCallback, useEffect, useMemo, useState } from "react";
import {
  exportRouter,
  fetchCapabilities,
  fetchConfig,
  fetchProfiles,
  openInEditor,
  previewRouter,
  type Capability,
  type CapabilityProfile,
  type OrganizeCacheFile,
  type RouterExportResult,
  type RouterGenerateRequest,
} from "./api";
import { ContentDiffView } from "./ContentDiffView";
import { useT } from "./LocaleContext";
import { Spinner } from "./Spinner";

export type RouterSource =
  | "candidates"
  | "group"
  | "manual"
  | "profile"
  | "fullCatalog";

type WizardStep = "config" | "preview" | "export";

export interface RouterWizardModalProps {
  open: boolean;
  onClose: () => void;
  workspace?: string;
  organizeCache?: OrganizeCacheFile | null;
  initialCapabilityIds?: string[];
  initialSource?: RouterSource;
  initialProfileId?: string;
}

function resolveMode(
  source: RouterSource,
  useAi: boolean,
): RouterGenerateRequest["mode"] {
  if (source === "fullCatalog") return "ai-full";
  return useAi ? "ai-selection" : "template";
}

export function RouterWizardModal({
  open,
  onClose,
  workspace: workspaceProp,
  organizeCache,
  initialCapabilityIds,
  initialSource = "manual",
  initialProfileId,
}: RouterWizardModalProps) {
  const t = useT();

  const [step, setStep] = useState<WizardStep>("config");
  const [workspace, setWorkspace] = useState("");
  const [source, setSource] = useState<RouterSource>(initialSource);
  const [useAi, setUseAi] = useState(initialSource === "fullCatalog");
  const [userNotes, setUserNotes] = useState("");
  const [groupIndex, setGroupIndex] = useState(0);
  const [manualSelected, setManualSelected] = useState<Set<string>>(new Set());
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [capsLoading, setCapsLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState<RouterExportResult | null>(
    null,
  );
  const [exportResult, setExportResult] = useState<RouterExportResult | null>(
    null,
  );
  const [previewing, setPreviewing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<CapabilityProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");

  const groups = organizeCache?.result.groups ?? [];
  const candidates = organizeCache?.result.routerCandidates ?? [];

  const resetState = useCallback(() => {
    setStep("config");
    setSource(initialSource);
    setUseAi(initialSource === "fullCatalog");
    setUserNotes("");
    setPreviewResult(null);
    setExportResult(null);
    setError(null);
    setPreviewing(false);
    setExporting(false);

    if (initialSource === "group" && initialCapabilityIds?.length && groups.length) {
      const idx = groups.findIndex((g) =>
        initialCapabilityIds.every((id) => g.capabilityIds.includes(id)),
      );
      setGroupIndex(idx >= 0 ? idx : 0);
    } else {
      setGroupIndex(0);
    }

    if (initialCapabilityIds?.length) {
      setManualSelected(new Set(initialCapabilityIds));
    } else if (initialSource === "candidates" && candidates.length) {
      setManualSelected(new Set(candidates.map((c) => c.id)));
    } else {
      setManualSelected(new Set());
    }

    setSelectedProfileId(initialProfileId ?? "");
  }, [initialSource, initialCapabilityIds, initialProfileId, groups, candidates]);

  useEffect(() => {
    if (!open) return;
    resetState();
    const ws = workspaceProp?.trim() ?? "";
    setWorkspace(ws);
    if (!ws) {
      void fetchConfig()
        .then((cfg) => {
          if (cfg.workspace) setWorkspace(cfg.workspace);
        })
        .catch(() => {
          /* optional */
        });
    }
  }, [open, workspaceProp, resetState]);

  useEffect(() => {
    if (!open) return;
    void fetchProfiles()
      .then((data) => {
        setProfiles(data.profiles);
        if (initialProfileId) {
          setSelectedProfileId(initialProfileId);
        } else if (data.profiles.length > 0 && initialSource === "profile") {
          setSelectedProfileId(data.profiles[0].id);
        }
      })
      .catch(() => setProfiles([]));
  }, [open, initialProfileId, initialSource]);

  useEffect(() => {
    if (!open || source !== "manual") return;
    setCapsLoading(true);
    void fetchCapabilities({ kind: "all" })
      .then((data) => setCapabilities(data.capabilities))
      .catch(() => setCapabilities([]))
      .finally(() => setCapsLoading(false));
  }, [open, source]);

  function getCapabilityIds(): string[] | undefined {
    if (source === "fullCatalog" || source === "profile") return undefined;
    if (source === "candidates") {
      if (candidates.length) return candidates.map((c) => c.id);
      return initialCapabilityIds?.length ? [...initialCapabilityIds] : [];
    }
    if (source === "group") {
      const group = groups[groupIndex];
      return group ? [...group.capabilityIds] : [];
    }
    return [...manualSelected];
  }

  function buildRequest(): RouterGenerateRequest | null {
    const ws = workspace.trim();
    if (!ws) return null;

    const mode = resolveMode(source, useAi);

    if (source === "profile") {
      if (!selectedProfileId) return null;
      return {
        workspace: ws,
        mode,
        profileId: selectedProfileId,
        ...(userNotes.trim() ? { userNotes: userNotes.trim() } : {}),
      };
    }

    const capabilityIds = getCapabilityIds();

    if (mode !== "ai-full" && (!capabilityIds || capabilityIds.length === 0)) {
      return null;
    }

    return {
      workspace: ws,
      mode,
      ...(capabilityIds?.length ? { capabilityIds } : {}),
      ...(userNotes.trim() ? { userNotes: userNotes.trim() } : {}),
    };
  }

  const canProceedFromConfig = useMemo(() => {
    if (!workspace.trim()) return false;
    if (source === "fullCatalog") return useAi;
    if (source === "profile") return profiles.length > 0 && Boolean(selectedProfileId);
    if (source === "group" && groups.length === 0) return false;
    const ids = getCapabilityIds();
    return Boolean(ids && ids.length > 0);
  }, [
    workspace,
    source,
    useAi,
    groups,
    groupIndex,
    manualSelected,
    candidates,
    profiles,
    selectedProfileId,
  ]);

  function handleSourceChange(next: RouterSource) {
    setSource(next);
    if (next === "fullCatalog") {
      setUseAi(true);
    }
    setPreviewResult(null);
    setExportResult(null);
  }

  function toggleManual(id: string) {
    setManualSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handlePreview() {
    const request = buildRequest();
    if (!request) return;

    setPreviewing(true);
    setError(null);
    try {
      const result = await previewRouter(request);
      setPreviewResult(result);
      setStep("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errRouterPreview);
    } finally {
      setPreviewing(false);
    }
  }

  async function handleExport() {
    const request = buildRequest();
    if (!request) return;

    setExporting(true);
    setError(null);
    try {
      const result = await exportRouter(request);
      setExportResult(result);
      setStep("export");
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errRouterExport);
    } finally {
      setExporting(false);
    }
  }

  async function handleOpenInEditor() {
    const path = exportResult?.filePath ?? previewResult?.filePath;
    if (!path) return;
    try {
      await openInEditor(path);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.openInEditorFailed);
    }
  }

  if (!open) return null;

  const capabilityIds = getCapabilityIds();

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal modal-wide router-wizard"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="router-wizard-title"
      >
        <div className="modal-header">
          <h2 id="router-wizard-title">{t.routerWizard}</h2>
          <button type="button" className="btn" onClick={onClose}>
            {t.routerClose}
          </button>
        </div>

        <div className="router-wizard-steps">
          {(["config", "preview", "export"] as const).map((s, i) => (
            <span
              key={s}
              className={
                step === s
                  ? "router-step active"
                  : i <
                      (["config", "preview", "export"] as const).indexOf(step)
                    ? "router-step done"
                    : "router-step"
              }
            >
              {s === "config"
                ? t.routerStepConfig
                : s === "preview"
                  ? t.routerStepPreview
                  : t.routerStepExport}
            </span>
          ))}
        </div>

        {error && <div className="alert error">{error}</div>}

        {step === "config" && (
          <div className="router-wizard-body">
            <label className="field">
              <span>{t.workspace}</span>
              <input
                type="text"
                value={workspace}
                onChange={(e) => setWorkspace(e.target.value)}
                placeholder={t.workspacePlaceholder}
              />
            </label>

            <fieldset className="router-source-options">
              <legend>{t.routerSource}</legend>
              {(
                [
                  ["candidates", t.routerSourceCandidates, candidates.length > 0],
                  ["group", t.routerSourceGroup, groups.length > 0],
                  ["profile", t.routerSourceProfile, profiles.length > 0],
                  ["manual", t.routerSourceManual, true],
                  ["fullCatalog", t.routerSourceFull, true],
                ] as const
              ).map(([value, label, enabled]) => (
                <label key={value} className="check">
                  <input
                    type="radio"
                    name="router-source"
                    value={value}
                    checked={source === value}
                    disabled={!enabled}
                    onChange={() => handleSourceChange(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            {source === "group" && groups.length > 0 && (
              <label className="field">
                <span>{t.routerSelectGroup}</span>
                <select
                  value={groupIndex}
                  onChange={(e) => setGroupIndex(Number(e.target.value))}
                >
                  {groups.map((g, i) => (
                    <option key={`${g.tag}-${i}`} value={i}>
                      {g.label} ({g.capabilityIds.length})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {source === "profile" && profiles.length > 0 && (
              <label className="field">
                <span>{t.profileSelect}</span>
                <select
                  value={selectedProfileId}
                  onChange={(e) => setSelectedProfileId(e.target.value)}
                >
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.capabilityIds.length})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {source === "manual" && (
              <div className="router-cap-list-wrap">
                <p className="muted">
                  {t.routerSelectCapabilities}{" "}
                  {t.routerCapabilityCount(manualSelected.size)}
                </p>
                {capsLoading ? (
                  <Spinner size={18} />
                ) : (
                  <div className="router-cap-list">
                    {capabilities.map((cap) => (
                      <label key={cap.id} className="check router-cap-item">
                        <input
                          type="checkbox"
                          checked={manualSelected.has(cap.id)}
                          onChange={() => toggleManual(cap.id)}
                        />
                        <span className="organize-name">{cap.name}</span>
                        <span className="badge">{t.kindLabel[cap.kind]}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {source !== "fullCatalog" && (
              <fieldset className="router-source-options">
                <legend>{t.routerMode}</legend>
                <label className="check">
                  <input
                    type="radio"
                    name="router-mode"
                    checked={!useAi}
                    onChange={() => setUseAi(false)}
                  />
                  {t.routerModeTemplate}
                </label>
                <label className="check">
                  <input
                    type="radio"
                    name="router-mode"
                    checked={useAi}
                    onChange={() => setUseAi(true)}
                  />
                  {t.routerModeAi}
                </label>
              </fieldset>
            )}

            {source === "fullCatalog" && (
              <p className="muted">{t.routerFullCatalogTemplateHint}</p>
            )}

            <label className="field">
              <span>{t.routerUserNotes}</span>
              <textarea
                rows={3}
                value={userNotes}
                onChange={(e) => setUserNotes(e.target.value)}
                placeholder={t.routerUserNotesPlaceholder}
              />
            </label>

            {capabilityIds && capabilityIds.length > 0 && source !== "manual" && source !== "profile" && (
              <p className="muted">{t.routerCapabilityCount(capabilityIds.length)}</p>
            )}

            <div className="actions">
              <button type="button" className="btn" onClick={onClose}>
                {t.routerClose}
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={!canProceedFromConfig || previewing}
                onClick={() => void handlePreview()}
              >
                {previewing && <Spinner size={14} />}
                {previewing ? t.routerPreviewing : t.routerPreview}
              </button>
            </div>
          </div>
        )}

        {step === "preview" && previewResult && (
          <div className="router-wizard-body">
            <div className="router-preview-meta">
              <p>
                <strong>{previewResult.routerName}</strong>
              </p>
              <p className="muted">
                <code>{previewResult.filePath}</code>
              </p>
            </div>

            {(previewResult.includedSkills.length > 0 ||
              previewResult.includedMcp.length > 0) && (
              <div className="router-included">
                {previewResult.includedSkills.length > 0 && (
                  <div>
                    <h4>{t.routerIncludedSkills}</h4>
                    <table className="organize-table">
                      <tbody>
                        {previewResult.includedSkills.map((s) => (
                          <tr key={s.name}>
                            <td className="organize-name">{s.name}</td>
                            <td className="muted">{s.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {previewResult.includedMcp.length > 0 && (
                  <div>
                    <h4>{t.routerIncludedMcp}</h4>
                    <table className="organize-table">
                      <tbody>
                        {previewResult.includedMcp.map((m) => (
                          <tr key={m.name}>
                            <td className="organize-name">{m.name}</td>
                            <td className="muted">{m.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <ContentDiffView
              filePath={previewResult.filePath}
              previous={previewResult.previous ?? ""}
              next={previewResult.content}
            />

            <div className="actions">
              <button
                type="button"
                className="btn"
                onClick={() => setStep("config")}
                disabled={exporting}
              >
                {t.routerBack}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => void handleExport()}
                disabled={exporting}
              >
                {exporting && <Spinner size={14} />}
                {exporting ? t.routerExporting : t.routerExport}
              </button>
            </div>
          </div>
        )}

        {step === "export" && exportResult && (
          <div className="router-wizard-body">
            <div className="router-success alert success">
              {exportResult.written
                ? t.routerExported(exportResult.filePath)
                : t.routerNoChanges}
            </div>
            {exportResult.backupPath && (
              <p className="muted">
                <code>{exportResult.backupPath}</code>
              </p>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={onClose}>
                {t.routerClose}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => void handleOpenInEditor()}
              >
                {t.openInEditor}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
