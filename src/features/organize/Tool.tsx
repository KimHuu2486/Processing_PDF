import { RotateCw, Trash2, Undo2 } from "lucide-react";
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
import { sanitizeFileName, suffixedFileName } from "../../pdf/naming";
import type { PageRotation } from "../../pdf/types";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { toInputFile } from "../shared/inputFile";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { LazyPdfPageCanvas } from "../shared/pdfPreview";
import { useFileAdmission } from "../shared/useFileAdmission";
import { usePdfDocument } from "../shared/usePdfDocument";
import {
  message,
  organizeOperation,
  type OrganizeInput,
  type OrganizeMessages,
} from "./operation";
import tool from "./tool";

const execution: Execution<OrganizeInput> = { kind: "local", local: organizeOperation };
const DEFAULT_NAME = "organized.pdf";

type PageItem = { id: string; pageIndex: number; rotation: PageRotation };

function makePages(source: SelectedPdf): PageItem[] {
  return Array.from({ length: source.pageCount }, (_, pageIndex) => ({
    id: `page-${pageIndex}`,
    pageIndex,
    rotation: 0,
  }));
}

export default function OrganizeTool() {
  const { t, localized } = useI18n<OrganizeMessages>();
  const [source, setSource] = useState<SelectedPdf | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    onAccepted: (loaded) => applySource(loaded[0]),
  });
  const preview = usePdfDocument(source?.file ?? null);

  const hasPageChanges = useMemo(
    () =>
      source !== null &&
      (pages.length !== source.pageCount ||
        pages.some(
          (page, index) => page.pageIndex !== index || page.rotation !== 0,
        )),
    [pages, source],
  );

  function applySource(next: SelectedPdf) {
    setSource(next);
    setPages(makePages(next));
    setOutputName(suffixedFileName(next.file.name, "_organized"));
    setInputError(null);
    job.reset();
  }

  function rotate(pageId: string) {
    setPages((current) =>
      current.map((page) =>
        page.id === pageId
          ? {
              ...page,
              rotation: ((page.rotation + 90) % 360) as PageRotation,
            }
          : page,
      ),
    );
  }

  function remove(pageId: string) {
    if (pages.length === 1) {
      setInputError(message("organize.error.last-page"));
      return;
    }
    setPages((current) => current.filter((page) => page.id !== pageId));
  }

  function process() {
    if (!source) return;
    setInputError(null);
    job.run({
      file: toInputFile(source),
      pages: pages.map(({ pageIndex, rotation }) => ({ pageIndex, rotation })),
      outputName: sanitizeFileName(outputName, DEFAULT_NAME),
    });
  }

  function restorePages() {
    if (source) setPages(makePages(source));
  }

  function resetAll() {
    admission.reset();
    setSource(null);
    setPages([]);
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
      hasChanges={source !== null || admission.isBusy}
      actions={
        source &&
        hasPageChanges &&
        job.status !== "processing" &&
        job.status !== "done" ? (
          <Button variant="ghost" onPress={restorePages}>
            <Undo2 className="size-4" aria-hidden="true" />
            {t("organize.restore")}
          </Button>
        ) : undefined
      }
      notice={t("organize.notice")}
    >
      <div className="space-y-6">
        {!source && (
          <FileDropzone
            accept={tool.accept}
            disabled={admission.isBusy}
            title={t("organize.drop-title")}
            onFiles={admission.addFiles}
            onError={setInputError}
          />
        )}

        {inputError && (
          <InlineError
            message={inputError}
            onDismiss={() => setInputError(null)}
          />
        )}
        {preview.error && <InlineError message={preview.error} />}
        <JobErrorNotice job={job} />
        <FileAdmissionFeedback admission={admission} />

        {source && job.status !== "done" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">
                  {source.file.name}
                </p>
                <p className="text-sm text-slate-500 tabular-nums">
                  {t("organize.remaining", {
                    pages: pages.length,
                    total: source.pageCount,
                    size: formatBytes(source.file.size),
                  })}
                </p>
              </div>
              {preview.loading && (
                <p className="text-sm text-slate-500" role="status">
                  {t("core.preview.pages-loading")}
                </p>
              )}
            </div>

            {preview.document && (
              <SortableGrid
                items={pages}
                getId={(page) => page.id}
                getLabel={(page) => t("organize.page-label", { page: page.pageIndex + 1 })}
                onReorder={setPages}
                label={t("organize.sortable")}
                disabled={job.status === "processing"}
                renderItem={(page, index) => (
                  <div className="space-y-3">
                    <div className="flex min-h-52 items-center justify-center overflow-hidden rounded-lg bg-slate-100 p-2">
                      <LazyPdfPageCanvas
                        document={preview.document!}
                        pageNumber={page.pageIndex + 1}
                        rotation={page.rotation}
                        maxWidth={220}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-700 tabular-nums">
                        {t("organize.position", { position: index + 1, page: page.pageIndex + 1 })}
                      </span>
                      <div className="flex gap-1">
                        <IconButton
                          variant="ghost"
                          isDisabled={job.status === "processing"}
                          aria-label={t("organize.rotate", { page: page.pageIndex + 1 })}
                          onPress={() => rotate(page.id)}
                        >
                          <RotateCw className="size-4" aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          variant="ghost"
                          className="text-red-700 hover:bg-red-50"
                          aria-label={t("organize.remove", { page: page.pageIndex + 1 })}
                          isDisabled={
                            job.status === "processing" || pages.length === 1
                          }
                          onPress={() => remove(page.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </IconButton>
                      </div>
                    </div>
                  </div>
                )}
              />
            )}

            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <label
                htmlFor="organize-output-name"
                className="mb-2 block text-sm font-medium text-slate-800"
              >
                {t("core.tool.output-name")}
              </label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="organize-output-name"
                  value={outputName}
                  disabled={job.status === "processing"}
                  onChange={(event) => setOutputName(event.target.value)}
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3"
                />
                <Button
                  variant="primary"
                  onPress={process}
                  isDisabled={job.status === "processing" || pages.length === 0}
                >
                  {t("organize.submit")}
                </Button>
              </div>
            </section>
          </>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
