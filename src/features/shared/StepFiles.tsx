import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import { formatBytes } from "../../ui/lib/format";
import { BatchFiles } from "./BatchFiles";
import { PdfRowThumbnail } from "./PdfRowThumbnail";
import { ToolFiles } from "./ToolFiles";
import type { FileAdmissionState } from "./useFileAdmission";
import type { OpenFiles } from "./useOpenFiles";
import type { BatchView } from "./useBatch";
import type { StepJob } from "./useStepJob";

export interface StepFilesProps {
  tool: Pick<ToolManifest, "id" | "accept" | "multiple">;
  files: Pick<OpenFiles, "items" | "isSeveral" | "remove"> & {
    admission: FileAdmissionState & { addFiles: (files: File[]) => Promise<void> };
  };
  work: { batch: BatchView; isLocked: boolean; job?: Pick<StepJob["job"], "isProcessing"> };
  /** The order of the files matters. */
  onMove?: (from: number, to: number) => void;
  /** Empties the tool, when its last file is removed. */
  onStartOver: () => void;
  /** The tool has a setting that names pages, which several files cannot share. */
  hasPages?: boolean;
  /** Another job of the tool is running. */
  isDisabled?: boolean;
  /** Replaces the usual line about the files that the tool takes. */
  types?: string;
}

/** The open files of a tool that takes one or several, and the way to add more. */
export function StepFiles({ tool, files, work, onStartOver, hasPages = false, isDisabled = false, types, onMove }: StepFilesProps) {
  const { t, locale } = useI18n();
  const { items, admission, isSeveral } = files;
  return (
    <div className="grid min-w-0 gap-2">
      {items.length > 0 && (
        <BatchFiles
          items={items.map(({ id, file, pageCount }) => {
            const size = formatBytes(file.size, locale);
            return {
              id,
              name: file.name,
              detail: pageCount ? t("core.tool.pages-and-size", { count: pageCount, size }) : size,
              thumbnail: pageCount ? <PdfRowThumbnail file={file} /> : undefined,
            };
          })}
          batch={work.batch}
          isDisabled={work.job?.isProcessing || isDisabled || admission.isBusy}
          onMove={onMove}
          onRemove={(id) => (items.length === 1 ? onStartOver() : files.remove(id))}
        />
      )}
      <ToolFiles
        tool={tool}
        admission={admission}
        onFiles={admission.addFiles}
        hasFiles={items.length > 0}
        isDisabled={work.isLocked || isDisabled}
        types={types}
      />
      {isSeveral && !onMove && (
        <p className="text-sm text-text-2">
          {t(hasPages ? "core.batch.all-pages" : "core.batch.for-all", { count: items.length })}
        </p>
      )}
    </div>
  );
}
