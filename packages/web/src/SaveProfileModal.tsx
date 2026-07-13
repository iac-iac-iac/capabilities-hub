import { useEffect, useState } from "react";
import { createProfile, type OrganizeResult } from "./api";
import { useT } from "./LocaleContext";
import { Spinner } from "./Spinner";

type OrganizeGroup = OrganizeResult["groups"][number];

interface Props {
  group: OrganizeGroup;
  open: boolean;
  onClose: () => void;
  onSaved: (profileId: string) => void;
}

export function SaveProfileModal({ group, open, onClose, onSaved }: Props) {
  const t = useT();
  const [id, setId] = useState(group.tag);
  const [label, setLabel] = useState(group.label);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setId(group.tag);
    setLabel(group.label);
    setError(null);
  }, [open, group]);

  if (!open) return null;

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const profile = await createProfile({
        id: id.trim() || undefined,
        label: label.trim(),
        capabilityIds: [...group.capabilityIds],
        tag: group.tag,
        description: group.description,
      });
      onSaved(profile.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.errProfileSave);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal save-profile-form"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="save-profile-title"
      >
        <div className="modal-header">
          <h2 id="save-profile-title">{t.profileSaveTitle}</h2>
          <button type="button" className="btn" onClick={onClose}>
            {t.diffCancel}
          </button>
        </div>

        {error && <div className="alert error">{error}</div>}

        <label className="field">
          <span>{t.profileId}</span>
          <input
            type="text"
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder={t.profileIdPlaceholder}
          />
        </label>

        <label className="field">
          <span>{t.profileLabel}</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>

        <p className="muted">
          {t.routerCapabilityCount(group.capabilityIds.length)}
        </p>

        <div className="actions">
          <button type="button" className="btn" onClick={onClose} disabled={saving}>
            {t.diffCancel}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => void handleSave()}
            disabled={saving || !label.trim()}
          >
            {saving && <Spinner size={14} />}
            {saving ? t.saving : t.profileSave}
          </button>
        </div>
      </div>
    </div>
  );
}
