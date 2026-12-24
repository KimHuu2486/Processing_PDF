import { useEffect, useState } from "react";

import { readDataOutput } from "../../pdf/jobData";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import type { ResultFile } from "../../platform/useJob";
import { FileList } from "../../ui/files/FileList";
import { formatBytes } from "../../ui/lib/format";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { moveItem } from "../shared/moveItem";
import { selectPdf, type SelectedPdf } from "../shared/pdfInput";
import { PdfRowThumbnail } from "../shared/PdfRowThumbnail";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileAdmission } from "../shared/useFileAdmission";
import { useToolJob } from "../shared/useToolJob";
import { Changes } from "./Changes";
import {
  compareOperation,
  DEFAULT_TOLERANCE,
  type CompareInput,
  type CompareMessages,
  type ComparisonReport,
} from "./operation";
import tool from "./tool";

const execution: Execution<CompareInput> = { kind: "local", local: compareOperation };
/** The higher one leaves out the noise of scans and of images that were compressed again. */
const TOLERANCES = { normal: DEFAULT_TOLERANCE, low: 72 } as const;
type Sensitivity = keyof typeof TOLERANCES;

type Item = SelectedPdf & { id: string };

/** The findings among the files of a finished job. */
function useReport(files: readonly ResultFile[]) {
  const [read, setRead] = useState<{ files: readonly ResultFile[]; report: ComparisonReport } | null>(null);
  useEffect(() => {
    if (files.length === 0) return;
    let isCurrent = true;
    void readDataOutput<ComparisonReport>({ files }).then((report) => {
      if (isCurrent) setRead({ files, report });
    });
    return () => {
      isCurrent = false;
    };
  }, [files]);
  return read?.files === files ? read.report : null;
}

/** The report is data for this screen. */
const isPicture = ({ mimeType }: { mimeType: string }) => mimeType === "image/png";

export default function CompareTool() {
  const { t, locale } = useI18n<CompareMessages>();
  const [items, setItems] = useState<readonly Item[]>([]);
  const [hasExtra, setHasExtra] = useState(false);
  const [sensitivity, setSensitivity] = useState<Sensitivity>("normal");
  const admission = useFileAdmission({
    kind: "pdf",
    parse: selectPdf,
    existing: items,
    onAccepted: (opened) => {
      const all = [...items, ...opened.map((file) => ({ ...file, id: crypto.randomUUID() }))];
      setHasExtra(all.length > 2);
      setItems(all.slice(0, 2));
    },
  });
  const job = useToolJob(execution, { changes: [items, sensitivity], canReturnSeveral: true, isDownload: isPicture });
  const report = useReport(job.files);
  const isLocked = job.isProcessing;
  const [before, after] = items;

  function startOver() {
    admission.reset();
    setItems([]);
    setHasExtra(false);
    job.reset();
  }

  function doneTitle() {
    if (!report) return t("compare.finished");
    const count = report.pages.filter(({ status }) => status !== "same").length;
    return count > 0 ? t("compare.done", { count }) : t("compare.done-same");
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={items.length === 0}
      action={
        <JobAction
          tool={tool}
          job={{ ...job, files: job.downloads }}
          label={t("compare.submit")}
          missing={after ? undefined : t("compare.need-two")}
          onRun={() =>
            after &&
            job.run({
              before: toInputFile(before, before.id),
              after: toInputFile(after, after.id),
              tolerance: TOLERANCES[sensitivity],
            })
          }
          doneTitle={doneTitle()}
          note={job.downloads.length > 0 ? t("compare.note") : undefined}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {items.length > 0 && (
          <FileList
            items={items.map(({ id, file, pageCount }, index) => ({
              id,
              name: file.name,
              detail: t("compare.file", {
                role: t(index === 0 ? "compare.before" : "compare.after"),
                pages: pageCount,
                size: formatBytes(file.size, locale),
              }),
              thumbnail: <PdfRowThumbnail file={file} />,
            }))}
            onMove={(from, to) => setItems((current) => moveItem([...current], from, to))}
            onRemove={(id) => {
              setHasExtra(false);
              setItems((current) => current.filter((item) => item.id !== id));
            }}
            isDisabled={isLocked}
          />
        )}
        <ToolFiles
          tool={{ ...tool, multiple: items.length < 2 }}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={items.length > 0}
          isDisabled={isLocked}
        />
        {hasExtra && <StatusLine tone="warning" text={t("compare.too-many")} />}
        {items.length === 1 && <p className="text-sm text-text-2">{t("compare.need-two")}</p>}
        {after && <p className="text-sm text-text-2">{t("compare.order-help")}</p>}
      </div>
      {after && report && <Changes before={before.file} after={after.file} report={report} />}
      {after && (
        <SettingsForm
          more={
            <Segmented
              label={t("compare.sensitivity")}
              value={sensitivity}
              onChange={setSensitivity}
              isDisabled={isLocked}
              options={[
                { id: "normal", label: t("compare.sensitivity.normal") },
                { id: "low", label: t("compare.sensitivity.low") },
              ]}
            />
          }
        >
          <p className="text-sm text-text-2">{t("compare.pages-help")}</p>
        </SettingsForm>
      )}
    </ToolPage>
  );
}
