import { useI18n } from "../../platform/i18n";
import { FileList } from "../../ui/files/FileList";
import { formatBytes } from "../../ui/lib/format";

export interface PlainFileProps {
  file: File;
  onRemove: () => void;
  isDisabled?: boolean;
}

/** The open file of a tool that does not work on a PDF. */
export function PlainFile({ file, onRemove, isDisabled }: PlainFileProps) {
  const { locale } = useI18n();
  return (
    <FileList
      items={[{ id: "source", name: file.name, detail: formatBytes(file.size, locale) }]}
      isDisabled={isDisabled}
      onRemove={onRemove}
    />
  );
}
