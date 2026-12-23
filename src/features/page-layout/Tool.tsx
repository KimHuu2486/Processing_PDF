import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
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
import { type PageSize, usePageSize } from "../shared/usePageSize";
import { usePdfDocument } from "../shared/usePdfDocument";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import {
  bookletOperation,
  hasRoom,
  nUpOperation,
  splitHalvesOperation,
  type BookletInput,
  type NUpInput,
  type PageLayoutMessages,
  type SplitHalvesInput,
} from "./operation";
import { bestGrid, bookletSheets, nUpSheets } from "./sheetLayout";
import { SheetPreview } from "./SheetPreview";
import tool from "./tool";

const MODES = ["n-up", "booklet", "halves"] as const;
const PER_SHEET = ["2", "4", "6", "8", "9", "16"] as const;
const ORIENTATIONS = ["auto", "portrait", "landscape"] as const;
/** In millimetres. */
const MAX_SPACE = 100;

type Mode = (typeof MODES)[number];

const executions: Record<Mode, Execution<NUpInput | BookletInput | SplitHalvesInput>> = {
  "n-up": { kind: "local", local: nUpOperation },
  booklet: { kind: "local", local: bookletOperation },
  halves: { kind: "local", local: splitHalvesOperation },
};
const SUFFIXES = { "n-up": "_sheets", booklet: "_booklet", halves: "_halves" } as const;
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
  const { t } = useI18n<PageLayoutMessages>();
  const [mode, setMode] = useState<Mode>(() => routeOption("mode", MODES));
  const [perSheet, setPerSheet] = useState<(typeof PER_SHEET)[number]>("2");
  const [paper, setPaper] = useState(DEFAULT_PAPER);
  const [orientation, setOrientation] = useState<NUpInput["orientation"]>("auto");
  const [order, setOrder] = useState<NUpInput["order"]>("rows");
  const [marginMm, setMarginMm] = useState(5);
  const [gapMm, setGapMm] = useState(5);
  const [binding, setBinding] = useState<BookletInput["binding"]>("left");
  const [cut, setCut] = useState<SplitHalvesInput["cut"]>("left-right");
  const [isReversed, setReversed] = useState(false);
  const [pages, setPages] = useState("");
  const [preview, setPreview] = useState(1);
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(() => {
    setPreview(1);
    setPages("");
  });
  const { document } = usePdfDocument(source?.file ?? null);
  const firstPage = usePageSize(document, 1);
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", SUFFIXES[mode]));
  const job = useToolJob(executions[mode], {
    changes: [
      source, mode, perSheet, paper, orientation, order, marginMm, gapMm, binding, cut, isReversed, pages, name.fileName,
    ],
  });
  const isLocked = job.isProcessing;
  const isHalves = mode === "halves";
  const pageCount = source?.pageCount ?? 1;
  const pageIndices = readPages(pages, pageCount);
  const isCut = pageIndices === undefined || pageIndices?.includes(preview - 1) === true;

  const size = paperInPoints(paper);
  const [margin, gap] = [mmToPoints(marginMm), mmToPoints(gapMm)];
  const count = Number(perSheet);
  // The operation asks for room for the longer direction of the grid, whichever way it lies.
  const isRoomy =
    mode === "booklet"
      ? hasRoom(size, 2, 1, margin, 2 * margin)
      : hasRoom(size, count / Math.floor(Math.sqrt(count)), 1, margin, gap);
  const nUp = { size, orientation, margin, gap, order };
  const grid = firstPage && isRoomy ? bestGrid(count, nUp, firstPage) : null;
  const booklet = { size, margin, binding };
  function plan() {
    if (!firstPage || !grid || isHalves) return null;
    return mode === "booklet" ? bookletSheets(booklet, pageCount) : nUpSheets({ ...nUp, ...grid }, firstPage, pageCount);
  }
  const sheets = plan();
  const paperCount = mode === "booklet" ? Math.ceil(pageCount / 4) : Math.ceil(pageCount / count);
  const blanks = mode === "booklet" ? 4 * paperCount - pageCount : 0;

  function missing() {
    if (checks.hasProblem || (isHalves && pageIndices === null)) return t("core.tool.check-fields");
    if (!isHalves && !isRoomy) return t("page-layout.no-room");
    if (mode === "n-up" && !grid) return t("core.job.preparing");
    return undefined;
  }

  function run() {
    if (!source) return;
    const common = { file: toInputFile(source), outputName: name.fileName };
    if (isHalves) {
      if (pageIndices !== null) job.run({ ...common, pageIndices, cut, reverse: isReversed });
    } else if (mode === "booklet") {
      job.run({ ...common, ...booklet });
    } else if (grid) {
      job.run({ ...common, ...nUp, ...grid });
    }
  }

  function startOver() {
    close();
    checks.reset();
    name.reset();
    job.reset();
  }

  function doneTitle() {
    if (isHalves) return t("page-layout.halves-done", { count: pageIndices?.length ?? pageCount });
    if (mode === "booklet") return t("page-layout.booklet-done", { count: paperCount });
    return t("page-layout.done", { pages: pageCount, count: paperCount });
  }

  const space = (label: string, field: string, value: number, onChange: (value: number) => void) => (
    <NumberField
      label={label}
      value={value}
      min={0}
      max={MAX_SPACE}
      isDisabled={isLocked}
      onChange={onChange}
      onTypedChange={checks.watch(field)}
    />
  );

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t(SUBMIT[mode])}
          missing={missing()}
          onRun={run}
          doneTitle={doneTitle()}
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
          <Select
            label={t("page-layout.mode")}
            value={mode}
            onChange={(next) => {
              checks.reset();
              setPreview(1);
              setMode(next);
            }}
            isDisabled={isLocked}
            options={MODES.map((id) => ({ id, label: t(`page-layout.mode.${id}`) }))}
          />
          {isHalves ? (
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
          )}
          {isHalves ? (
            <SettingsForm
              key="halves"
              more={
                pageCount > 1 ? (
                  <PagesField value={pages} onChange={setPages} pageCount={pageCount} isDisabled={isLocked} />
                ) : undefined
              }
            >
              <Segmented
                label={t("page-layout.cut")}
                value={cut}
                onChange={setCut}
                isDisabled={isLocked}
                options={(["left-right", "top-bottom"] as const).map((id) => ({ id, label: t(`page-layout.cut.${id}`) }))}
              />
              <Checkbox
                label={cut === "left-right" ? t("page-layout.right-first") : t("page-layout.bottom-first")}
                isSelected={isReversed}
                onChange={setReversed}
                isDisabled={isLocked}
              />
              <p className="text-sm text-text-2">{t("page-layout.halves-help")}</p>
            </SettingsForm>
          ) : (
            <SettingsForm
              key={mode}
              more={
                mode === "booklet" ? (
                  <>
                    {space(t("page-layout.margin"), "margin", marginMm, setMarginMm)}
                    <Segmented
                      label={t("page-layout.binding")}
                      value={binding}
                      onChange={setBinding}
                      isDisabled={isLocked}
                      options={(["left", "right"] as const).map((id) => ({ id, label: t(`page-layout.binding.${id}`) }))}
                    />
                  </>
                ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      <Select
                        label={t("page-layout.orientation")}
                        value={orientation}
                        onChange={setOrientation}
                        isDisabled={isLocked}
                        options={ORIENTATIONS.map((id) => ({ id, label: t(`page-layout.orientation.${id}`) }))}
                      />
                      <Select
                        label={t("page-layout.order")}
                        value={order}
                        onChange={setOrder}
                        isDisabled={isLocked}
                        options={(["rows", "columns"] as const).map((id) => ({ id, label: t(`page-layout.order.${id}`) }))}
                      />
                      {space(t("page-layout.margin"), "margin", marginMm, setMarginMm)}
                      {space(t("page-layout.gap"), "gap", gapMm, setGapMm)}
                    </div>
                )
              }
            >
              {mode === "n-up" && (
                <Select
                  label={t("page-layout.per-sheet")}
                  value={perSheet}
                  onChange={setPerSheet}
                  isDisabled={isLocked}
                  options={PER_SHEET.map((id) => ({ id, label: id }))}
                />
              )}
              <PaperFields value={paper} onChange={setPaper} checks={checks} isDisabled={isLocked} />
              <div className="grid gap-1 text-sm text-text-2">
                <p>
                  {mode === "booklet"
                    ? t("page-layout.booklet-help", { count: paperCount })
                    : t("page-layout.sheets-needed", { count: paperCount })}{" "}
                  {blanks > 0 && t("page-layout.booklet-blanks", { count: blanks })}
                </p>
                <p>{t("page-layout.losses")}</p>
              </div>
            </SettingsForm>
          )}
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
