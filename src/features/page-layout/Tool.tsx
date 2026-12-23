import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { readPages } from "../shared/readPages";
import { routeOption } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { type PageSize, usePageSize } from "../shared/usePageSize";
import { usePdfDocument } from "../shared/usePdfDocument";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import type { PageLayoutMessages, SplitHalvesInput } from "./operation";
import { bookletSheets, nUpSheets } from "./sheetLayout";
import { SheetPreview } from "./SheetPreview";
import step, { bookletSettings, isRoomy, MODES, nUpSettings, type PageLayoutSettings } from "./step";
import tool from "./tool";

const SUBMIT = {
  "n-up": "page-layout.submit",
  booklet: "page-layout.submit-booklet",
  halves: "page-layout.submit-halves",
} as const;

/** The cut and the order of the halves, over the previewed page. */
function CutLine({ size, cut, reverse }: { size: PageSize; cut: SplitHalvesInput["cut"]; reverse: boolean }) {
  const { width, height } = size;
  const isUpright = cut === "left-right";
  const fontSize = Math.min(width, height) / 8;
  const centers = isUpright
    ? [[width / 4, height / 2], [(3 * width) / 4, height / 2]]
    : [[width / 2, height / 4], [width / 2, (3 * height) / 4]];
  return (
    <g className="fill-select stroke-select">
      <line
        x1={isUpright ? width / 2 : 0}
        x2={isUpright ? width / 2 : width}
        y1={isUpright ? 0 : height / 2}
        y2={isUpright ? height : height / 2}
        strokeWidth={2}
        strokeDasharray="8 6"
        vectorEffect="non-scaling-stroke"
      />
      {centers.map(([x, y], index) => (
        <text key={index} x={x} y={y} fontSize={fontSize} stroke="none" textAnchor="middle" dominantBaseline="central">
          {reverse ? 2 - index : index + 1}
        </text>
      ))}
    </g>
  );
}

export default function PageLayoutTool() {
  const { t, locale } = useI18n<PageLayoutMessages>();
  const [settings, setSettings] = useState<PageLayoutSettings>(() => ({
    ...step.initial(t, locale),
    mode: routeOption("mode", MODES),
  }));
  const [preview, setPreview] = useState(1);
  function change(next: Partial<PageLayoutSettings>) {
    if (next.mode) setPreview(1);
    setSettings((current) => ({ ...current, ...next }));
  }
  const checks = useFieldChecks();
  const files = usePdfFiles(() => {
    setPreview(1);
    change({ pages: "" });
  });
  const { source, isSeveral } = files;
  const { document } = usePdfDocument(source?.file ?? null);
  const firstPage = usePageSize(document, 1);
  const { mode, cut, isReversed } = settings;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", step.output(settings).suffix));
  const work = useStepJob(step, {
    tool,
    files: files.items,
    settings,
    outputName: name.fileName,
    firstPage: firstPage ?? undefined,
  });
  const isHalves = mode === "halves";
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = isSeveral ? undefined : readPages(settings.pages, pageCount);
  const isCut = pageIndices === undefined || pageIndices?.includes(preview - 1) === true;

  function plan() {
    if (!firstPage || isHalves || !isRoomy(settings)) return null;
    return mode === "booklet"
      ? bookletSheets(bookletSettings(settings), pageCount)
      : nUpSheets(nUpSettings(settings, firstPage), firstPage, pageCount);
  }
  const sheets = plan();
  const paperCount = Math.ceil(pageCount / (mode === "booklet" ? 4 : Number(settings.perSheet)));

  function missing() {
    if (checks.hasProblem || (isHalves && pageIndices === null)) return t("core.tool.check-fields");
    return step.problem?.(settings, t);
  }

  function startOver() {
    files.close();
    checks.reset();
    name.reset();
    work.reset();
  }

  function doneTitle() {
    if (isHalves) return t("page-layout.halves-done", { count: pageIndices?.length ?? pageCount });
    if (mode === "booklet") return t("page-layout.booklet-done", { count: paperCount });
    return t("page-layout.done", { pages: pageCount, count: paperCount });
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t(SUBMIT[mode])}
          missing={missing()}
          onRun={() => work.run()}
          doneTitle={doneTitle()}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      {source && (
        <>
          <step.Form
            settings={settings}
            onChange={change}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
            preview={
              isHalves ? (
                <PagePreview
                  file={source.file}
                  page={preview}
                  pageCount={pageCount}
                  onPageChange={setPreview}
                  help={isCut ? undefined : t("core.preview.unchanged")}
                  over={(shown) => isCut && <CutLine size={shown} cut={cut} reverse={isReversed} />}
                />
              ) : (
                document &&
                sheets && (
                  <SheetPreview
                    document={document}
                    sheets={sheets}
                    current={preview}
                    onChange={setPreview}
                    label={mode === "booklet" ? t("page-layout.side") : t("page-layout.sheet")}
                    isFolded={mode === "booklet"}
                  />
                )
              )
            }
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
