import { useState } from "react";

import {
  Button,
  FileDropzone,
  formatBytes,
  InlineError,
  JobErrorNotice,
  JobStatus,
  ToolLayout,
} from "../../components";
import { cn } from "../../lib/cn";
import { sanitizeFileName, suffixedFileName } from "../../pdf/naming";
import type { PageNumberPosition } from "../../pdf/types";
import { validatePageRange } from "../../pdf/validation";
import { toJobErrorInfo } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { toInputFile } from "../shared/inputFile";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { PdfPageCanvas } from "../shared/pdfPreview";
import { useFileAdmission } from "../shared/useFileAdmission";
import { usePdfDocument } from "../shared/usePdfDocument";
import {
  pageNumbersOperation,
  POSITIONS,
  type PageNumbersInput,
  type PageNumbersMessages,
} from "./operation";
import tool from "./tool";

const execution: Execution<PageNumbersInput> = { kind: "local", local: pageNumbersOperation };
const DEFAULT_NAME = "numbered.pdf";

function previewPosition(position: PageNumberPosition) {
  return cn(
    "absolute rounded bg-white/90 px-1.5 py-0.5 font-semibold text-slate-900 shadow-sm",
    position.startsWith("top") ? "top-4" : "bottom-4",
    position.endsWith("left") && "left-4",
    position.endsWith("center") && "left-1/2 -translate-x-1/2",
    position.endsWith("right") && "right-4",
  );
}

export default function PageNumbersTool() {
  const { t, localized } = useI18n<PageNumbersMessages>();
  const [source, setSource] = useState<SelectedPdf | null>(null);
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(1);
  const [startNumber, setStartNumber] = useState(1);
  const [position, setPosition] =
    useState<PageNumberPosition>("bottom-center");
  const [fontSize, setFontSize] = useState(12);
  const [margin, setMargin] = useState(24);
  const [previewPage, setPreviewPage] = useState(1);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [inputError, setInputError] = useState<Message | null>(null);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    onAccepted: (loaded) => applySource(loaded[0]),
  });
  const preview = usePdfDocument(source?.file ?? null);

  function applySource(next: SelectedPdf) {
    setSource(next);
    setStart(1);
    setEnd(next.pageCount);
    setStartNumber(1);
    setPosition("bottom-center");
    setFontSize(12);
    setMargin(24);
    setPreviewPage(1);
    setOutputName(suffixedFileName(next.file.name, "_numbered"));
    setInputError(null);
    job.reset();
  }

  function process() {
    if (!source) return;
    setInputError(null);
    try {
      job.run({
        file: toInputFile(source),
        range: validatePageRange({ start, end }, source.pageCount),
        startNumber,
        position,
        fontSize,
        margin,
        outputName: sanitizeFileName(outputName, DEFAULT_NAME),
      });
    } catch (error) {
      setInputError(toJobErrorInfo(error).message);
    }
  }

  function resetAll() {
    admission.reset();
    setSource(null);
    setInputError(null);
    setOutputName(DEFAULT_NAME);
    job.reset();
  }

  const shownNumber =
    startNumber + Math.max(0, Math.min(previewPage, end) - start);

  return (
    <ToolLayout
      title={localized(tool.title)}
      description={localized(tool.description)}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={source !== null || admission.isBusy}
      notice={t("page-numbers.notice")}
    >
      <div className="space-y-6">
        {!source && (
          <FileDropzone
            accept={tool.accept}
            disabled={admission.isBusy}
            title={t("page-numbers.drop-title")}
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
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
            <section className="min-w-0 space-y-5 rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <p className="truncate font-semibold text-slate-900">
                  {source.file.name}
                </p>
                <p className="text-sm text-slate-500 tabular-nums">
                  {t("core.tool.pages-and-size", {
                    count: source.pageCount,
                    size: formatBytes(source.file.size),
                  })}
                </p>
              </div>

              <fieldset disabled={job.status === "processing"}>
                <legend className="text-sm font-semibold text-slate-900">
                  {t("page-numbers.range")}
                </legend>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2 text-sm font-medium text-slate-700">
                    {t("page-numbers.from")}
                    <input
                      type="number"
                      min={1}
                      max={source.pageCount}
                      value={start}
                      onChange={(event) => setStart(Number(event.target.value))}
                      className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                    />
                  </label>
                  <label className="space-y-2 text-sm font-medium text-slate-700">
                    {t("page-numbers.to")}
                    <input
                      type="number"
                      min={1}
                      max={source.pageCount}
                      value={end}
                      onChange={(event) => setEnd(Number(event.target.value))}
                      className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                    />
                  </label>
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-sm font-medium text-slate-700">
                  {t("page-numbers.start-number")}
                  <input
                    type="number"
                    step={1}
                    value={startNumber}
                    disabled={job.status === "processing"}
                    onChange={(event) =>
                      setStartNumber(Number(event.target.value))
                    }
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                  />
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-700">
                  {t("page-numbers.position")}
                  <select
                    value={position}
                    disabled={job.status === "processing"}
                    onChange={(event) =>
                      setPosition(event.target.value as PageNumberPosition)
                    }
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                  >
                    {POSITIONS.map((value) => (
                      <option key={value} value={value}>
                        {t(`page-numbers.position.${value}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-700">
                  {t("page-numbers.font-size")}
                  <input
                    type="number"
                    min={8}
                    max={48}
                    value={fontSize}
                    disabled={job.status === "processing"}
                    onChange={(event) =>
                      setFontSize(Number(event.target.value))
                    }
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                  />
                </label>
                <label className="space-y-2 text-sm font-medium text-slate-700">
                  {t("page-numbers.margin")}
                  <input
                    type="number"
                    min={0}
                    max={72}
                    value={margin}
                    disabled={job.status === "processing"}
                    onChange={(event) => setMargin(Number(event.target.value))}
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-2 text-sm font-medium text-slate-700">
                {t("core.tool.output-name")}
                <input
                  value={outputName}
                  disabled={job.status === "processing"}
                  onChange={(event) => setOutputName(event.target.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
                />
              </label>

              <Button
                variant="primary"
                onPress={process}
                isDisabled={job.status === "processing"}
              >
                {t("page-numbers.submit")}
              </Button>
            </section>

            <section
              aria-labelledby="number-preview-title"
              className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2
                  id="number-preview-title"
                  className="font-semibold text-slate-900"
                >
                  {t("page-numbers.preview")}
                </h2>
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  {t("page-numbers.preview-page")}
                  <input
                    type="number"
                    min={1}
                    max={source.pageCount}
                    value={previewPage}
                    disabled={job.status === "processing"}
                    onChange={(event) =>
                      setPreviewPage(
                        Math.max(
                          1,
                          Math.min(source.pageCount, Number(event.target.value)),
                        ),
                      )
                    }
                    className="min-h-11 w-20 rounded-lg border border-slate-300 bg-white px-2 tabular-nums"
                  />
                </label>
              </div>
              <div className="flex min-h-96 items-center justify-center overflow-auto">
                {preview.document && (
                  <div className="relative inline-block">
                    <PdfPageCanvas
                      document={preview.document}
                      pageNumber={previewPage}
                      maxWidth={360}
                    />
                    {previewPage >= start && previewPage <= end && (
                      <span
                        className={previewPosition(position)}
                        style={{ fontSize: `${Math.max(8, fontSize)}px` }}
                      >
                        {shownNumber}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <p className="mt-3 text-pretty text-xs text-slate-600">
                {t("page-numbers.preview-hint")}
              </p>
            </section>
          </div>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
