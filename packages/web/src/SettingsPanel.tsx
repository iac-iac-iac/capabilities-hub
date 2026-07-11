import { useEffect, useState } from "react";
import {
  fetchConfig,
  fetchProviders,
  saveHubConfig,
  type AiProviderId,
  type AiProviderMeta,
  type HubConfigPublic,
} from "./api";
import { useLocale, useT } from "./LocaleContext";
import type { Locale } from "./i18n";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (options?: { workspaceChanged?: boolean }) => void;
}

export function SettingsPanel({ open, onClose, onSaved }: SettingsPanelProps) {
  const t = useT();
  const { locale, setLocale } = useLocale();
  const [catalog, setCatalog] = useState<AiProviderMeta[]>([]);
  const [config, setConfig] = useState<HubConfigPublic | null>(null);
  const [provider, setProvider] = useState<AiProviderId>("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [workspace, setWorkspace] = useState("");
  const [initialWorkspace, setInitialWorkspace] = useState("");
  const [uiLocale, setUiLocale] = useState<Locale>("ru");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const activeMeta = catalog.find((p) => p.id === provider);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    void Promise.all([fetchProviders(), fetchConfig()])
      .then(([providers, cfg]) => {
        setCatalog(providers);
        setConfig(cfg);
        const p = cfg.ai?.provider ?? "openai";
        setProvider(p);
        const settings = cfg.ai?.providers?.[p];
        setApiKey("");
        setModel(settings?.model ?? providers.find((x) => x.id === p)?.defaultModel ?? "");
        setBaseUrl(
          settings?.baseUrl ??
            providers.find((x) => x.id === p)?.defaultBaseUrl ??
            "",
        );
        const ws = cfg.workspace ?? "";
        setWorkspace(ws);
        setInitialWorkspace(ws);
        setUiLocale(cfg.locale ?? "ru");
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : t.errLoad),
      )
      .finally(() => setLoading(false));
  }, [open]);

  function onProviderChange(next: AiProviderId) {
    setProvider(next);
    const meta = catalog.find((p) => p.id === next);
    const settings = config?.ai?.providers?.[next];
    setModel(settings?.model ?? meta?.defaultModel ?? "");
    setBaseUrl(settings?.baseUrl ?? meta?.defaultBaseUrl ?? "");
    setApiKey("");
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const providerPatch: {
        apiKey?: string;
        model?: string;
        baseUrl?: string;
      } = {
        model: model.trim() || undefined,
        baseUrl: baseUrl.trim() || undefined,
      };
      if (apiKey.trim()) providerPatch.apiKey = apiKey.trim();

      const saved = await saveHubConfig({
        locale: uiLocale,
        workspace: workspace.trim() || undefined,
        ai: {
          provider,
          providers: { [provider]: providerPatch },
        },
      });
      setConfig(saved);
      setApiKey("");
      setLocale(saved.locale ?? "ru");
      const workspaceChanged =
        (saved.workspace ?? "") !== (initialWorkspace ?? "");
      setInitialWorkspace(saved.workspace ?? "");
      setWorkspace(saved.workspace ?? "");
      setMessage(t.settingsSaved);
      onSaved?.({ workspaceChanged });
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errSave);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="settings-title"
      >
        <div className="modal-header">
          <h2 id="settings-title">{t.settings}</h2>
          <button type="button" className="btn" onClick={onClose}>
            ✕
          </button>
        </div>

        {loading && <p className="muted">{t.loading}</p>}
        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}

        {!loading && (
          <>
            <section className="panel">
              <h3>{t.uiLanguage}</h3>
              <label className="field">
                <select
                  className="select"
                  value={uiLocale}
                  onChange={(e) => setUiLocale(e.target.value as Locale)}
                >
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </label>
            </section>

            <section className="panel">
              <h3>{t.workspace}</h3>
              <p className="muted">{t.workspaceHint}</p>
              <label className="field">
                <span>Path</span>
                <input
                  className="input"
                  value={workspace}
                  onChange={(e) => setWorkspace(e.target.value)}
                  placeholder={t.workspacePlaceholder}
                />
              </label>
            </section>

            <section className="panel">
              <h3>{t.aiProvider}</h3>
              <p className="muted">{t.aiProviderHint}</p>
              <div className="provider-grid">
                {catalog.map((p) => (
                  <label
                    key={p.id}
                    className={
                      provider === p.id ? "provider-card active" : "provider-card"
                    }
                  >
                    <input
                      type="radio"
                      name="provider"
                      value={p.id}
                      checked={provider === p.id}
                      onChange={() => onProviderChange(p.id)}
                    />
                    <strong>{p.name}</strong>
                    <span className="muted">{p.description}</span>
                  </label>
                ))}
              </div>
            </section>

            {activeMeta && (
              <section className="panel">
                <h3>{t.providerSettings(activeMeta.name)}</h3>
                {activeMeta.requiresApiKey && (
                  <label className="field">
                    <span>API Key</span>
                    <input
                      type="password"
                      className="input"
                      placeholder={activeMeta.keyHint}
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                    />
                    <span className="muted small">
                      {config?.ai?.providers?.[provider]?.apiKey
                        ? t.apiKeySaved(config.ai.providers[provider]?.apiKey ?? "")
                        : t.apiKeyMissing}
                    </span>
                  </label>
                )}
                <label className="field">
                  <span>{t.model}</span>
                  <input
                    className="input"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder={activeMeta.defaultModel}
                  />
                </label>
                {(provider === "ollama" || activeMeta.defaultBaseUrl) && (
                  <label className="field">
                    <span>Base URL</span>
                    <input
                      className="input"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder={activeMeta.defaultBaseUrl}
                    />
                  </label>
                )}
                <p className="muted small">
                  <a href={activeMeta.docsUrl} target="_blank" rel="noreferrer">
                    {t.docsLink}
                  </a>
                </p>
              </section>
            )}

            <div className="actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                {saving ? t.saving : t.saveSettings}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
