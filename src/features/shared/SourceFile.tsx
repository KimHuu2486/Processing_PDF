import { useI18n } from "../../platform/i18n";
import { FileList } from "../../ui/files/FileList";
import { formatBytes } from "../../ui/lib/format";
import type { SelectedPdf } from "./pdfInput";
import { PdfRowThumbnail } from "./PdfRowThumbnail";

export interface SourceFileProps {
  source: SelectedPdf;
  onRemove: () => void;
  isDisabled?: boolean;
}

/** The open file of a simple tool that works on one PDF. */
export function SourceFile({ source: { file, pageCount }, onRemove, isDisabled }: SourceFileProps) {
  const { t, locale } = useI18n();
  return (
    <FileList
      items={[
        {
          id: "source",
          name: file.name,
          detail: t("core.tool.pages-and-size", {
            count: pageCount,
            size: formatBytes(file.size, locale),
          }),
          thumbnail: <PdfRowThumbnail file={file} />,
        },
      ]}
      isDisabled={isDisabled}
      onRemove={onRemove}
    />
  );
}
