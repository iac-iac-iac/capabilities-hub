import { ContentDiffModal } from "./ContentDiffModal";
import { useT } from "./LocaleContext";
import type { DescriptionUpdateResult } from "./api";

interface Props {
  result: DescriptionUpdateResult;
  onConfirm: () => void;
  onClose: () => void;
  saving: boolean;
}

export function DescriptionDiffModal({
  result,
  onConfirm,
  onClose,
  saving,
}: Props) {
  const t = useT();

  return (
    <ContentDiffModal
      title={t.diffTitle}
      filePath={result.filePath}
      previous={result.previous}
      next={result.next}
      onClose={onClose}
      onConfirm={onConfirm}
      saving={saving}
    />
  );
}
