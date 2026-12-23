import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { PagesField } from "../shared/PagesField";
import { DEFAULT_PAPER, paperInPoints } from "../shared/paper";
import { PaperFields } from "../shared/PaperFields";
import { readPages } from "../shared/readPages";
import { routeOption } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { mmToPoints } from "../shared/units";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import type { PageSize } from "../shared/usePageSize";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { addMargins, fitOnPaper } from "./fit";
import {
  pageMarginsOperation,
  resizePagesOperation,
  type PageMarginsInput,
  type PageSizeMessages,
  type ResizePagesInput,
} from "./operation";
import tool from "./tool";

const MODES = ["paper", "margins"] as const;
const ORIENTATIONS = ["auto", "portrait", "landscape"] as const;
const SIDES = ["top", "bottom", "left", "right"] as const;
/** In millimetres. */
const MAX_MARGIN = 500;

type Mode = (typeof MODES)[number];

const executions: Record<Mode, Execution<ResizePagesInput | PageMarginsInput>> = {
  paper: { kind: "local", local: resizePagesOperation },
  margins: { kind: "local", local: pageMarginsOperation },
};

export default function PageSizeTool() {
  const { t } = useI18n<PageSizeMessages>();
  const [mode, setMode] = useState<Mode>(() => routeOption("mode", MODES));
  const [paper, setPaper] = useState(DEFAULT_PAPER);
  const [orientation, setOrientation] = useState<ResizePagesInput["orientation"]>("auto");
  const [content, setContent] = useState<ResizePagesInput["content"]>("fit");
  const [margins, setMargins] = useState({ top: 10, bottom: 10, left: 10, right: 10 });
  const [marginMode, setMarginMode] = useState<PageMarginsInput["mode"]>("expand");
  const [pages, setPages] = useState("");
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(() => {
    setPreviewPage(1);
    setPages("");
  });
  const isPaper = mode === "paper";
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", isPaper ? "_resized" : "_margins"));
  const job = useToolJob(executions[mode], {
    changes: [source, mode, paper, orientation, content, margins, marginMode, pages, name.fileName],
  });
  const isLocked = job.isProcessing;
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = readPages(pages, pageCount);
  const isChanged = pageIndices === undefined || pageIndices?.includes(previewPage - 1) === true;

  const paperSettings = { size: paperInPoints(paper), orientation, content };
  const marginSettings = {
    margins: {
      top: mmToPoints(margins.top),
      right: mmToPoints(margins.right),
      bottom: mmToPoints(margins.bottom),
      left: mmToPoints(margins.left),
    },
    mode: marginMode,
  };

  function missing() {
    if (pageIndices === null || checks.hasProblem) return t("core.tool.check-fields");
    if (!isPaper && SIDES.every((side) => margins[side] === 0)) return t("page-size.error.margins");
    return undefined;
  }

  function run() {
    if (!source || pageIndices === null) return;
    const common = { file: toInputFile(source), pageIndices, outputName: name.fileName };
    job.run({ ...common, ...(isPaper ? paperSettings : marginSettings) });
  }

  function startOver() {
    close();
    checks.reset();
    name.reset();
    job.reset();
  }

  function place(size: PageSize) {
    if (!isChanged) return null;
    return isPaper ? fitOnPaper(size, paperSettings) : addMargins(size, marginSettings);
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={isPaper ? t("page-size.submit") : t("page-size.submit-margins")}
          missing={missing()}
          onRun={run}
          doneTitle={t(isPaper ? "page-size.done" : "page-size.margins-done", {
            count: pageIndices?.length ?? pageCount,
          })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          <Segmented
            label={t("page-size.mode")}
            value={mode}
            onChange={(next) => {
              checks.reset();
              setMode(next);
            }}
            isDisabled={isLocked}
            options={MODES.map((id) => ({ id, label: t(`page-size.mode.${id}`) }))}
          />
          <PagePreview
            file={source.file}
            page={previewPage}
            pageCount={pageCount}
            onPageChange={setPreviewPage}
            help={isChanged ? undefined : t("core.preview.unchanged")}
            place={place}
          />
          <SettingsForm
            key={mode}
            more={
              isPaper || pageCount > 1 ? (
                <>
                  {isPaper && (
                    <Select
                      label={t("page-size.orientation")}
                      value={orientation}
                      onChange={setOrientation}
                      isDisabled={isLocked}
                      options={ORIENTATIONS.map((id) => ({ id, label: t(`page-size.orientation.${id}`) }))}
                    />
                  )}
                  {pageCount > 1 && (
                    <PagesField value={pages} onChange={setPages} pageCount={pageCount} isDisabled={isLocked} />
                  )}
                </>
              ) : undefined
            }
          >
            {isPaper ? (
              <>
                <PaperFields value={paper} onChange={setPaper} checks={checks} isDisabled={isLocked} />
                <div className="grid gap-2">
                  <Segmented
                    label={t("page-size.content")}
                    value={content}
                    onChange={setContent}
                    isDisabled={isLocked}
                    options={(["fit", "keep"] as const).map((id) => ({ id, label: t(`page-size.content.${id}`) }))}
                  />
                  {content === "keep" && <p className="text-sm text-text-2">{t("page-size.keep-help")}</p>}
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  {SIDES.map((side) => (
                    <NumberField
                      key={side}
                      label={t(`page-size.${side}`)}
                      value={margins[side]}
                      min={0}
                      max={MAX_MARGIN}
                      isDisabled={isLocked}
                      onChange={(value) => setMargins({ ...margins, [side]: value })}
                      onTypedChange={checks.watch(side)}
                    />
                  ))}
                </div>
                <Segmented
                  label={t("page-size.margin-mode")}
                  value={marginMode}
                  onChange={setMarginMode}
                  isDisabled={isLocked}
                  options={(["expand", "shrink"] as const).map((id) => ({ id, label: t(`page-size.margin-mode.${id}`) }))}
                />
              </>
            )}
          </SettingsForm>
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
