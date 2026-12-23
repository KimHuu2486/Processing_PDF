import { FileText, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";

import {
  Button,
  FileDropzone,
  formatBytes,
  IconButton,
  InlineError,
  JobErrorNotice,
  JobStatus,
  SortableGrid,
  ToolLayout,
} from "../../components";
import { sanitizePdfFilename } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { toInputFile } from "../shared/inputFile";
import { PdfFileThumbnail } from "../shared/PdfFileThumbnail";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { useFileAdmission } from "../shared/useFileAdmission";
import { mergeOperation, type MergeInput, type MergeMessages } from "./operation";
import tool from "./tool";

const execution: Execution<MergeInput> = { kind: "local", local: mergeOperation };
const DEFAULT_NAME = "merged.pdf";

type MergeItem = SelectedPdf & { id: string };

export default function MergeTool() {
  const { t, localized } = useI18n<MergeMessages>();
  const [items, setItems] = useState<MergeItem[]>([]);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    existing: items,
    onAccepted: (loaded) => setItems((current) => [
      ...current, ...loaded.map((item) => ({ ...item, id: crypto.randomUUID() })),
    ]),
  });

  const totals = useMemo(
    () => ({
      bytes: items.reduce((sum, item) => sum + item.file.size, 0),
      pages: items.reduce((sum, item) => sum + item.pageCount, 0),
    }),
    [items],
  );

  const locked = admission.isBusy || job.status === "processing" || job.status === "done";

  function process() {
    job.run({
      files: items.map((item) => toInputFile(item, item.id)),
      outputName: sanitizePdfFilename(outputName, DEFAULT_NAME),
    });
  }

  function resetAll() {
    admission.reset();
    setItems([]);
    setOutputName(DEFAULT_NAME);
    setInputError(null);
    job.reset();
  }

  return (
    <ToolLayout
      title={localized(tool.title)}
      description={localized(tool.description)}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={items.length > 0 || admission.isBusy}
      notice={t("merge.notice")}
    >
      <div className="space-y-6">
        <FileDropzone
          accept={tool.accept}
          multiple
          disabled={locked}
          title={t("merge.drop-title")}
          description={t("merge.drop-description")}
          onFiles={admission.addFiles}
          onError={setInputError}
        />

        {inputError && (
          <InlineError message={inputError} onDismiss={() => setInputError(null)} />
        )}
        <FileAdmissionFeedback admission={admission} />
        <JobErrorNotice job={job} />

        {items.length > 0 && (
          <section aria-labelledby="merge-files-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="merge-files-title" className="font-semibold text-slate-900">
                {t("merge.order")}
              </h2>
              <p className="text-sm text-slate-500 tabular-nums">
                {t("merge.summary", {
                  files: items.length,
                  pages: totals.pages,
                  size: formatBytes(totals.bytes),
                })}
              </p>
            </div>
            <SortableGrid
              items={items}
              getId={(item) => item.id}
              getLabel={(item) => item.file.name}
              onReorder={setItems}
              label={t("merge.sortable")}
              className="lg:grid-cols-2 xl:grid-cols-2"
              disabled={locked}
              renderItem={(item) => (
                <div className="space-y-3">
                  <PdfFileThumbnail
                    file={item.file}
                    label={t("core.preview.first-page-of", { name: item.file.name })}
                  />
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                      <FileText className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-slate-900">
                        {item.file.name}
                      </span>
                      <span className="text-sm text-slate-500 tabular-nums">
                        {t("core.tool.pages-and-size", {
                          count: item.pageCount,
                          size: formatBytes(item.file.size),
                        })}
                      </span>
                    </span>
                    <IconButton
                      variant="ghost"
                      className="text-red-700 hover:bg-red-50"
                      isDisabled={locked}
                      onPress={() =>
                        setItems((current) =>
                          current.filter((entry) => entry.id !== item.id),
                        )
                      }
                      aria-label={t("core.tool.remove", { name: item.file.name })}
                    >
                      <Trash2 className="size-5" aria-hidden="true" />
                    </IconButton>
                  </div>
                </div>
              )}
            />
          </section>
        )}

        {items.length > 0 && job.status !== "done" && (
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <label
              htmlFor="merge-output-name"
              className="mb-2 block text-sm font-medium text-slate-800"
            >
              {t("core.tool.output-name")}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="merge-output-name"
                value={outputName}
                disabled={job.status === "processing"}
                onChange={(event) => setOutputName(event.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
              />
              <Button
                variant="primary"
                onPress={process}
                isDisabled={locked || items.length < 2}
              >
                {t("merge.submit")}
              </Button>
            </div>
          </div>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
