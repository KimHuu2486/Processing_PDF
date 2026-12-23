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
import { sanitizeFileName, suffixedFileName } from "../../pdf/naming";
import { validatePageRange } from "../../pdf/validation";
import { toJobErrorInfo } from "../../platform/errors";
import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { FileAdmissionFeedback } from "../shared/FileAdmissionFeedback";
import { toInputFile } from "../shared/inputFile";
import { PdfFileThumbnail } from "../shared/PdfFileThumbnail";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { useFileAdmission } from "../shared/useFileAdmission";
import { splitOperation, type SplitInput, type SplitMessages } from "./operation";
import tool from "./tool";

const execution: Execution<SplitInput> = { kind: "local", local: splitOperation };
const DEFAULT_NAME = "split.pdf";

function defaultName(file: File, start: number, end: number) {
  return suffixedFileName(file.name, `_pages_${start}-${end}`);
}

export default function SplitTool() {
  const { t, localized } = useI18n<SplitMessages>();
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(1);
  const [outputName, setOutputName] = useState(DEFAULT_NAME);
  const [outputNameCustomized, setOutputNameCustomized] = useState(false);
  const [inputError, setInputError] = useState<Message | null>(null);
  const job = useJob(execution);
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    onAccepted: (loaded) => applySelected(loaded[0]),
  });

  function applySelected(value: SelectedPdf) {
    setSelected(value);
    setStart(1);
    setEnd(value.pageCount);
    setOutputName(defaultName(value.file, 1, value.pageCount));
    setOutputNameCustomized(false);
    job.reset();
  }

  function changeRange(nextStart: number, nextEnd: number) {
    setStart(nextStart);
    setEnd(nextEnd);
    if (!outputNameCustomized && selected) {
      setOutputName(defaultName(selected.file, nextStart, nextEnd));
    }
  }

  function process() {
    if (!selected) return;
    setInputError(null);
    try {
      job.run({
        file: toInputFile(selected),
        range: validatePageRange({ start, end }, selected.pageCount),
        outputName: sanitizeFileName(outputName, DEFAULT_NAME),
      });
    } catch (error) {
      setInputError(toJobErrorInfo(error).message);
    }
  }

  function resetAll() {
    admission.reset();
    setSelected(null);
    setStart(1);
    setEnd(1);
    setOutputNameCustomized(false);
    setInputError(null);
    job.reset();
  }

  return (
    <ToolLayout
      title={localized(tool.title)}
      description={localized(tool.description)}
      icon={<tool.icon />}
      onReset={resetAll}
      hasChanges={selected !== null || admission.isBusy}
      notice={t("split.notice")}
    >
      <div className="space-y-6">
        {!selected && (
          <FileDropzone
            accept={tool.accept}
            disabled={admission.isBusy}
            title={t("split.drop-title")}
            onFiles={admission.addFiles}
            onError={setInputError}
          />
        )}

        {inputError && (
          <InlineError message={inputError} onDismiss={() => setInputError(null)} />
        )}
        <JobErrorNotice job={job} />
        <FileAdmissionFeedback admission={admission} />

        {selected && job.status !== "done" && (
          <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <p className="truncate font-semibold text-slate-900">
                {selected.file.name}
              </p>
              <p className="text-sm text-slate-500 tabular-nums">
                {t("core.tool.pages-and-size", {
                  count: selected.pageCount,
                  size: formatBytes(selected.file.size),
                })}
              </p>
            </div>

            <PdfFileThumbnail
              file={selected.file}
              label={t("core.preview.first-page-of", { name: selected.file.name })}
              maxWidth={280}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium text-slate-800">
                {t("split.start")}
                <input
                  type="number"
                  min={1}
                  max={selected.pageCount}
                  value={start}
                  disabled={job.status === "processing"}
                  onChange={(event) => changeRange(Number(event.target.value), end)}
                  className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                />
              </label>
              <label className="space-y-2 text-sm font-medium text-slate-800">
                {t("split.end")}
                <input
                  type="number"
                  min={1}
                  max={selected.pageCount}
                  value={end}
                  disabled={job.status === "processing"}
                  onChange={(event) => changeRange(start, Number(event.target.value))}
                  className="min-h-11 w-full rounded-lg border border-slate-300 px-3 tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-2 text-sm font-medium text-slate-800">
              {t("core.tool.output-name")}
              <input
                value={outputName}
                disabled={job.status === "processing"}
                onChange={(event) => {
                  setOutputName(event.target.value);
                  setOutputNameCustomized(true);
                }}
                className="min-h-11 w-full rounded-lg border border-slate-300 px-3"
              />
            </label>

            <Button
              variant="primary"
              onPress={process}
              isDisabled={job.status === "processing"}
              className="w-full sm:w-auto"
            >
              {t("split.submit")}
            </Button>
          </section>
        )}

        <JobStatus job={job} onReset={resetAll} />
      </div>
    </ToolLayout>
  );
}
