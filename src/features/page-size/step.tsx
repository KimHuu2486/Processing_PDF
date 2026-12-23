import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { PagesField } from "../shared/PagesField";
import { DEFAULT_PAPER, describePaperChoice, isPaper, type Paper, paperInPoints } from "../shared/paper";
import { PaperFields } from "../shared/PaperFields";
import { readPages } from "../shared/readPages";
import { numberIn, oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { mmToPoints } from "../shared/units";
import {
  pageMarginsOperation,
  resizePagesOperation,
  type PageMarginsInput,
  type PageSizeMessages,
  type ResizePagesInput,
} from "./operation";

export const MODES = ["paper", "margins"] as const;
const ORIENTATIONS = ["auto", "portrait", "landscape"] as const;
const CONTENTS = ["fit", "keep"] as const;
const MARGIN_MODES = ["expand", "shrink"] as const;
const SIDES = ["top", "bottom", "left", "right"] as const;
/** In millimetres. */
const MAX_MARGIN = 500;

export interface PageSizeSettings {
  mode: (typeof MODES)[number];
  paper: Paper;
  orientation: ResizePagesInput["orientation"];
  content: ResizePagesInput["content"];
  /** In millimetres. */
  margins: Readonly<Record<(typeof SIDES)[number], number>>;
  marginMode: PageMarginsInput["mode"];
  /** As typed. Empty means every page. */
  pages: string;
}

const executions: Record<PageSizeSettings["mode"], Execution<ResizePagesInput | PageMarginsInput>> = {
  paper: { kind: "local", local: resizePagesOperation },
  margins: { kind: "local", local: pageMarginsOperation },
};

export const paperSettings = ({ paper, orientation, content }: PageSizeSettings) => ({
  size: paperInPoints(paper),
  orientation,
  content,
});

export const marginSettings = ({ margins, marginMode }: PageSizeSettings) => ({
  margins: {
    top: mmToPoints(margins.top),
    right: mmToPoints(margins.right),
    bottom: mmToPoints(margins.bottom),
    left: mmToPoints(margins.left),
  },
  mode: marginMode,
});

function Form({
  settings,
  onChange,
  pageCount = 1,
  checks,
  isDisabled,
  preview,
}: StepFormProps<PageSizeSettings>) {
  const { t } = useI18n<PageSizeMessages>();
  const { mode, paper, orientation, content, margins, marginMode } = settings;
  const isOnPaper = mode === "paper";
  return (
    <>
      <Segmented
        label={t("page-size.mode")}
        value={mode}
        onChange={(next) => {
          checks.reset();
          onChange({ mode: next });
        }}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`page-size.mode.${id}`) }))}
      />
      {preview}
      <SettingsForm
        key={mode}
        more={
          isOnPaper || pageCount > 1 ? (
            <>
              {isOnPaper && (
                <Select
                  label={t("page-size.orientation")}
                  value={orientation}
                  onChange={(next) => onChange({ orientation: next })}
                  isDisabled={isDisabled}
                  options={ORIENTATIONS.map((id) => ({ id, label: t(`page-size.orientation.${id}`) }))}
                />
              )}
              {pageCount > 1 && (
                <PagesField
                  value={settings.pages}
                  onChange={(pages) => onChange({ pages })}
                  pageCount={pageCount}
                  isDisabled={isDisabled}
                />
              )}
            </>
          ) : undefined
        }
      >
        {isOnPaper ? (
          <>
            <PaperFields value={paper} onChange={(next) => onChange({ paper: next })} checks={checks} isDisabled={isDisabled} />
            <div className="grid gap-2">
              <Segmented
                label={t("page-size.content")}
                value={content}
                onChange={(next) => onChange({ content: next })}
                isDisabled={isDisabled}
                options={CONTENTS.map((id) => ({ id, label: t(`page-size.content.${id}`) }))}
              />
              {content === "keep" && <p className="text-sm text-text-2">{t("page-size.keep-help")}</p>}
            </div>
          </>
        ) : (
          <>
            <div className="grid gap-4 @lg:grid-cols-2">
              {SIDES.map((side) => (
                <NumberField
                  key={side}
                  label={t(`page-size.${side}`)}
                  value={margins[side]}
                  min={0}
                  max={MAX_MARGIN}
                  isDisabled={isDisabled}
                  onChange={(value) => onChange({ margins: { ...margins, [side]: value } })}
                  onTypedChange={checks.watch(side)}
                />
              ))}
            </div>
            <Segmented
              label={t("page-size.margin-mode")}
              value={marginMode}
              onChange={(next) => onChange({ marginMode: next })}
              isDisabled={isDisabled}
              options={MARGIN_MODES.map((id) => ({ id, label: t(`page-size.margin-mode.${id}`) }))}
            />
          </>
        )}
      </SettingsForm>
    </>
  );
}

const margin = numberIn(0, MAX_MARGIN);

export default defineStep<PageSizeMessages>()({
  tool: "page-size",
  initial: (): PageSizeSettings => ({
    mode: "paper",
    paper: DEFAULT_PAPER,
    orientation: "auto",
    content: "fit",
    margins: { top: 10, bottom: 10, left: 10, right: 10 },
    marginMode: "expand",
    pages: "",
  }),
  Form,
  execution: ({ mode }) => executions[mode],
  toInput: (settings, file, { outputName, isForAnyFile }) => ({
    file: toInputFile(file),
    pageIndices: isForAnyFile ? undefined : (readPages(settings.pages, file.pageCount) ?? undefined),
    outputName,
    ...(settings.mode === "paper" ? paperSettings(settings) : marginSettings(settings)),
  }),
  output: ({ mode }) => ({ suffix: mode === "paper" ? "_resized" : "_margins", extension: ".pdf" }),
  problem: ({ mode, margins }, t) =>
    mode === "margins" && SIDES.every((side) => margins[side] === 0) ? t("page-size.error.margins") : undefined,
  summary: ({ mode, paper, margins }, t, locale) =>
    mode === "paper"
      ? describePaperChoice(paper, locale)
      : `${t("page-size.mode.margins")}: ${SIDES.map((side) => new Intl.NumberFormat(locale).format(margins[side])).join(", ")} mm`,
  isSettings: shape<PageSizeSettings>({
    mode: oneOf(MODES),
    paper: isPaper,
    orientation: oneOf(ORIENTATIONS),
    content: oneOf(CONTENTS),
    margins: shape({ top: margin, bottom: margin, left: margin, right: margin }),
    marginMode: oneOf(MARGIN_MODES),
    pages: textUpTo(0),
  }),
});
