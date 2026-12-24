import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { PagesField } from "../shared/PagesField";
import { DEFAULT_PAPER, describePaperChoice, isPaper, type Paper, paperInPoints } from "../shared/paper";
import { PaperFields } from "../shared/PaperFields";
import { readFirstPageSize } from "../shared/pdfMetadata";
import { readPages } from "../shared/readPages";
import { flag, numberIn, oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { mmToPoints } from "../shared/units";
import type { PageSize } from "../shared/usePageSize";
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
import { bestGrid } from "./sheetLayout";

export const MODES = ["n-up", "booklet", "halves"] as const;
const PER_SHEET = ["2", "4", "6", "8", "9", "16"] as const;
const ORIENTATIONS = ["auto", "portrait", "landscape"] as const;
const ORDERS = ["rows", "columns"] as const;
const BINDINGS = ["left", "right"] as const;
const CUTS = ["left-right", "top-bottom"] as const;
/** In millimetres. */
const MAX_SPACE = 100;

export interface PageLayoutSettings {
  mode: (typeof MODES)[number];
  perSheet: (typeof PER_SHEET)[number];
  paper: Paper;
  orientation: NUpInput["orientation"];
  order: NUpInput["order"];
  marginMm: number;
  gapMm: number;
  binding: BookletInput["binding"];
  cut: SplitHalvesInput["cut"];
  isReversed: boolean;
  /** As typed. Empty means every page. */
  pages: string;
}

const executions: Record<PageLayoutSettings["mode"], Execution<NUpInput | BookletInput | SplitHalvesInput>> = {
  "n-up": { kind: "local", local: nUpOperation },
  booklet: { kind: "local", local: bookletOperation },
  halves: { kind: "local", local: splitHalvesOperation },
};
const SUFFIXES = { "n-up": "_sheets", booklet: "_booklet", halves: "_halves" } as const;

/** The operation asks for room for the longer direction of the grid, whichever way it lies. */
export function isRoomy({ mode, perSheet, paper, marginMm, gapMm }: PageLayoutSettings): boolean {
  const [size, margin, gap] = [paperInPoints(paper), mmToPoints(marginMm), mmToPoints(gapMm)];
  const count = Number(perSheet);
  return mode === "booklet"
    ? hasRoom(size, 2, 1, margin, 2 * margin)
    : hasRoom(size, count / Math.floor(Math.sqrt(count)), 1, margin, gap);
}

export const bookletSettings = ({ paper, marginMm, binding }: PageLayoutSettings) => ({
  size: paperInPoints(paper),
  margin: mmToPoints(marginMm),
  binding,
});

/** Several pages on a sheet, with the grid that suits the first page. */
export function nUpSettings(settings: PageLayoutSettings, firstPage: PageSize) {
  const { paper, orientation, order, marginMm, gapMm, perSheet } = settings;
  const sheet = {
    size: paperInPoints(paper),
    orientation,
    order,
    margin: mmToPoints(marginMm),
    gap: mmToPoints(gapMm),
  };
  return { ...sheet, ...bestGrid(Number(perSheet), sheet, firstPage) };
}

const papersNeeded = ({ mode, perSheet }: PageLayoutSettings, pageCount: number) =>
  Math.ceil(pageCount / (mode === "booklet" ? 4 : Number(perSheet)));

function Form({
  settings,
  onChange,
  pageCount,
  checks,
  isDisabled,
  preview,
}: StepFormProps<PageLayoutSettings>) {
  const { t } = useI18n<PageLayoutMessages>();
  const { mode, perSheet, paper, cut } = settings;
  const paperCount = papersNeeded(settings, pageCount ?? 1);
  const blanks = mode === "booklet" && pageCount ? 4 * paperCount - pageCount : 0;

  const space = (label: string, field: "marginMm" | "gapMm") => (
    <NumberField
      label={label}
      value={settings[field]}
      min={0}
      max={MAX_SPACE}
      isDisabled={isDisabled}
      onChange={(value) => onChange({ [field]: value })}
      onTypedChange={checks.watch(field)}
    />
  );

  return (
    <>
      <Select
        label={t("page-layout.mode")}
        value={mode}
        onChange={(next) => {
          checks.reset();
          onChange({ mode: next });
        }}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`page-layout.mode.${id}`) }))}
      />
      {preview}
      {mode === "halves" ? (
        <SettingsForm
          key="halves"
          more={
            pageCount !== undefined && pageCount > 1 ? (
              <PagesField
                value={settings.pages}
                onChange={(pages) => onChange({ pages })}
                pageCount={pageCount}
                isDisabled={isDisabled}
              />
            ) : undefined
          }
        >
          <Segmented
            label={t("page-layout.cut")}
            value={cut}
            onChange={(next) => onChange({ cut: next })}
            isDisabled={isDisabled}
            options={CUTS.map((id) => ({ id, label: t(`page-layout.cut.${id}`) }))}
          />
          <Checkbox
            label={cut === "left-right" ? t("page-layout.right-first") : t("page-layout.bottom-first")}
            isSelected={settings.isReversed}
            onChange={(isReversed) => onChange({ isReversed })}
            isDisabled={isDisabled}
          />
          <p className="text-sm text-text-2">{t("page-layout.halves-help")}</p>
        </SettingsForm>
      ) : (
        <SettingsForm
          key={mode}
          more={
            mode === "booklet" ? (
              <>
                {space(t("page-layout.margin"), "marginMm")}
                <Segmented
                  label={t("page-layout.binding")}
                  value={settings.binding}
                  onChange={(binding) => onChange({ binding })}
                  isDisabled={isDisabled}
                  options={BINDINGS.map((id) => ({ id, label: t(`page-layout.binding.${id}`) }))}
                />
              </>
            ) : (
              <div className="grid gap-4 @lg:grid-cols-2">
                <Select
                  label={t("page-layout.orientation")}
                  value={settings.orientation}
                  onChange={(orientation) => onChange({ orientation })}
                  isDisabled={isDisabled}
                  options={ORIENTATIONS.map((id) => ({ id, label: t(`page-layout.orientation.${id}`) }))}
                />
                <Select
                  label={t("page-layout.order")}
                  value={settings.order}
                  onChange={(order) => onChange({ order })}
                  isDisabled={isDisabled}
                  options={ORDERS.map((id) => ({ id, label: t(`page-layout.order.${id}`) }))}
                />
                {space(t("page-layout.margin"), "marginMm")}
                {space(t("page-layout.gap"), "gapMm")}
              </div>
            )
          }
        >
          {mode === "n-up" && (
            <Select
              label={t("page-layout.per-sheet")}
              value={perSheet}
              onChange={(next) => onChange({ perSheet: next })}
              isDisabled={isDisabled}
              options={PER_SHEET.map((id) => ({ id, label: id }))}
            />
          )}
          <PaperFields value={paper} onChange={(next) => onChange({ paper: next })} checks={checks} isDisabled={isDisabled} />
          <div className="grid gap-1 text-sm text-text-2">
            {pageCount !== undefined ? (
              <p>
                {mode === "booklet"
                  ? t("page-layout.booklet-help", { count: paperCount })
                  : t("page-layout.sheets-needed", { count: paperCount })}{" "}
                {blanks > 0 && t("page-layout.booklet-blanks", { count: blanks })}
              </p>
            ) : (
              mode === "booklet" && <p>{t("page-layout.booklet-print")}</p>
            )}
            <p>{t("page-layout.losses")}</p>
          </div>
        </SettingsForm>
      )}
    </>
  );
}

const space = numberIn(0, MAX_SPACE);

export default defineStep<PageLayoutMessages>()({
  tool: "page-layout",
  initial: (): PageLayoutSettings => ({
    mode: "n-up",
    perSheet: "2",
    paper: DEFAULT_PAPER,
    orientation: "auto",
    order: "rows",
    marginMm: 5,
    gapMm: 5,
    binding: "left",
    cut: "left-right",
    isReversed: false,
    pages: "",
  }),
  Form,
  execution: ({ mode }) => executions[mode],
  toInput: (settings, file, { outputName, isForAnyFile }) => {
    const common = { file: toInputFile(file), outputName };
    if (settings.mode === "halves") {
      const pageIndices = isForAnyFile ? undefined : (readPages(settings.pages, file.pageCount) ?? undefined);
      return { ...common, pageIndices, cut: settings.cut, reverse: settings.isReversed };
    }
    if (settings.mode === "booklet") return { ...common, ...bookletSettings(settings) };
    if (file.firstPage) return { ...common, ...nUpSettings(settings, file.firstPage) };
    return readFirstPageSize(file.file).then((size) => ({ ...common, ...nUpSettings(settings, size) }));
  },
  output: ({ mode }) => ({ suffix: SUFFIXES[mode], extension: ".pdf" }),
  problem: (settings, t) =>
    settings.mode !== "halves" && !isRoomy(settings) ? t("page-layout.no-room") : undefined,
  summary: ({ mode, perSheet, paper }, t, locale) => {
    const parts = [t(`page-layout.mode.${mode}`)];
    if (mode === "n-up") parts.push(`${t("page-layout.per-sheet")}: ${perSheet}`);
    if (mode !== "halves") parts.push(describePaperChoice(paper, locale));
    return parts.join(", ");
  },
  isSettings: shape<PageLayoutSettings>({
    mode: oneOf(MODES),
    perSheet: oneOf(PER_SHEET),
    paper: isPaper,
    orientation: oneOf(ORIENTATIONS),
    order: oneOf(ORDERS),
    marginMm: space,
    gapMm: space,
    binding: oneOf(BINDINGS),
    cut: oneOf(CUTS),
    isReversed: flag,
    pages: textUpTo(0),
  }),
});
