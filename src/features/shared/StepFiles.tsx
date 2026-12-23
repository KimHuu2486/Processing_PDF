import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import { formatBytes } from "../../ui/lib/format";
import { BatchFiles } from "./BatchFiles";
import { PdfRowThumbnail } from "./PdfRowThumbnail";
import { ToolFiles } from "./ToolFiles";
import type { PdfFiles } from "./usePdfFiles";
import type { StepJob } from "./useStepJob";

export interface StepFilesProps {
  tool: Pick<ToolManifest, "id" | "accept" | "multiple">;
  files: PdfFiles;
  work: StepJob;
  /** Empties the tool, when its last file is removed. */
  onStartOver: () => void;
  /** The tool has a setting that names pages, which several files cannot share. */
  hasPages?: boolean;
}

/** The open files of a tool that takes one or several, and the way to add more. */
export function StepFiles({ tool, files, work, onStartOver, hasPages = false }: StepFilesProps) {
  const { t, locale } = useI18n();
  const { items, admission, isSeveral } = files;
  return (
    <div className="grid min-w-0 gap-2">
      {items.length > 0 && (
        <BatchFiles
          items={items.map(({ id, file, pageCount }) => ({
            id,
            name: file.name,
            detail: t("core.tool.pages-and-size", { count: pageCount, size: formatBytes(file.size, locale) }),
            thumbnail: <PdfRowThumbnail file={file} />,
          }))}
          batch={work.batch}
          isDisabled={work.job.isProcessing || admission.isBusy}
          onRemove={(id) => (items.length === 1 ? onStartOver() : files.remove(id))}
        />
      )}
      <ToolFiles
        tool={tool}
        admission={admission}
        onFiles={admission.addFiles}
        hasFiles={items.length > 0}
        isDisabled={work.isLocked}
      />
      {isSeveral && (
        <p className="text-sm text-text-2">
          {t(hasPages ? "core.batch.all-pages" : "core.batch.for-all", { count: items.length })}
        </p>
      )}
    </div>
  );
}
