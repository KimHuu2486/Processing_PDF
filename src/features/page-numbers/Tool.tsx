import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PagePreview } from "../shared/PagePreview";
import { PageRangeFields } from "../shared/PageRangeFields";
import { routeOption } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { mmToPoints } from "../shared/units";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { PAGE_FONT, usePageFont } from "../shared/usePageFont";
import type { PageSize } from "../shared/usePageSize";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { layOutEdgeTexts } from "./edgeLayout";
import { HeaderFooterFields } from "./HeaderFooterFields";
import { MoreNumberFields, NumberFields } from "./NumberFields";
import {
  headerFooterOperation,
  numberPagesOperation,
  type HeaderFooterInput,
  type NumberPagesInput,
  type PageNumbersMessages,
} from "./operation";
import { edgesOf, hasStyleProblem, isInRange, type Mode, type Settings, templateOf } from "./settings";
import { localDate, tokenName, toOperationTexts } from "./tokens";
import tool from "./tool";

const executions: Record<Mode, Execution<NumberPagesInput | HeaderFooterInput>> = {
  numbers: { kind: "local", local: numberPagesOperation },
  "header-footer": { kind: "local", local: headerFooterOperation },
};
const MODES = ["numbers", "header-footer"] as const;
const NO_TEXTS = { left: "", center: "", right: "" };

const defaults = (pageCount: number, mode: Mode, footer: string): Settings => ({
  mode,
  range: { start: 1, end: pageCount },
  startNumber: 1,
  facingPages: false,
  fontSize: 12,
  marginMm: 10,
  position: "bottom-center",
  style: "decimal",
  prefix: "",
  suffix: "",
  withTotal: false,
  header: NO_TEXTS,
  footer: { ...NO_TEXTS, center: footer },
  date: localDate(),
});

export default function PageNumbersTool() {
  const { t, locale } = useI18n<PageNumbersMessages>();
  const footer = `${tokenName("page", locale)} / ${tokenName("total", locale)}`;
  const [settings, setSettings] = useState(() => defaults(1, routeOption("mode", MODES), footer));
  const [previewPage, setPreviewPage] = useState(1);
  const checks = useFieldChecks();
  const widthOf = usePageFont();
  const { source, admission, close } = usePdfSource(({ pageCount }) => {
    setSettings(defaults(pageCount, settings.mode, footer));
    setPreviewPage(1);
  });
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_numbered"));
  const { mode, range, startNumber, facingPages, fontSize } = settings;
  const job = useToolJob(executions[mode], { changes: [source, settings, locale, name.fileName] });
  const isLocked = job.isProcessing;
  const pageCount = source?.pageCount ?? 1;
  const count = range.end - range.start + 1;
  const margin = mmToPoints(settings.marginMm);
  const change = (next: Partial<Settings>) => setSettings({ ...settings, ...next });
  const isNumbering = mode === "numbers";
  const texts = [settings.header, settings.footer].flatMap((edge) => Object.values(edge));
  const hasDate = texts.some((text) => text.normalize("NFC").includes(tokenName("date", "vi")) || text.includes(tokenName("date", "en")));

  function missing() {
    if (count < 1) return t("core.error.page-range", { count: pageCount });
    if (checks.hasProblem) return t("page-numbers.error.settings");
    if (isNumbering) return hasStyleProblem(settings) ? t("page-numbers.error.style-range") : undefined;
    if (hasDate && !settings.date) return t("page-numbers.error.settings");
    return texts.some((text) => text.trim()) ? undefined : t("page-numbers.error.empty");
  }

  function run() {
    if (!source) return;
    const common = {
      file: toInputFile(source),
      range,
      startNumber,
      facingPages,
      fontSize,
      margin,
      outputName: name.fileName,
    };
    if (isNumbering) {
      job.run({ ...common, template: templateOf(settings), style: settings.style, position: settings.position });
    } else {
      job.run({
        ...common,
        header: toOperationTexts(settings.header),
        footer: toOperationTexts(settings.footer),
        date: settings.date || localDate(),
        locale,
      });
    }
  }

  function startOver() {
    close();
    checks.reset();
    name.reset();
    job.reset();
  }

  const drawTexts = (size: PageSize) =>
    layOutEdgeTexts(size, edgesOf(settings, previewPage, pageCount, locale), widthOf, {
      fontSize,
      margin,
      mirrored: facingPages && previewPage % 2 === 0,
    })?.map((line) => (
      <text
        key={`${line.x} ${line.y}`}
        x={line.x}
        y={size.height - line.y}
        fontSize={line.size}
        fontFamily={`"${PAGE_FONT}", sans-serif`}
        fill="#1f1f24"
      >
        {line.text}
      </text>
    ));

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={isNumbering ? t("page-numbers.submit") : t("page-numbers.submit-header-footer")}
          missing={missing()}
          onRun={run}
          doneTitle={t(isNumbering ? "page-numbers.done" : "page-numbers.header-footer-done", { count })}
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
            label={t("page-numbers.mode")}
            value={mode}
            onChange={(next) => change({ mode: next })}
            isDisabled={isLocked}
            options={MODES.map((id) => ({ id, label: t(`page-numbers.mode.${id}`) }))}
          />
          <PagePreview
            file={source.file}
            page={previewPage}
            pageCount={pageCount}
            onPageChange={setPreviewPage}
            help={isInRange(settings, previewPage) ? undefined : t("core.preview.unchanged")}
            over={drawTexts}
          />
          <SettingsForm
            more={
              <>
                {isNumbering && <MoreNumberFields settings={settings} onChange={change} isDisabled={isLocked} />}
                {!isNumbering && hasDate && (
                  <TextField
                    label={t("page-numbers.date")}
                    type="date"
                    value={settings.date}
                    onChange={(date) => change({ date })}
                    isDisabled={isLocked}
                  />
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  <NumberField
                    label={t("page-numbers.font-size")}
                    value={fontSize}
                    min={4}
                    max={72}
                    isDisabled={isLocked}
                    onChange={(size) => change({ fontSize: size })}
                    onTypedChange={checks.watch("fontSize")}
                  />
                  <NumberField
                    label={t("page-numbers.margin")}
                    value={settings.marginMm}
                    max={50}
                    isDisabled={isLocked}
                    onChange={(marginMm) => change({ marginMm })}
                    onTypedChange={checks.watch("margin")}
                  />
                </div>
                <Checkbox
                  label={t("page-numbers.facing")}
                  help={t("page-numbers.facing-help")}
                  isSelected={facingPages}
                  onChange={(isFacing) => change({ facingPages: isFacing })}
                  isDisabled={isLocked}
                />
              </>
            }
          >
            {isNumbering ? (
              <NumberFields settings={settings} onChange={change} isDisabled={isLocked} />
            ) : (
              <HeaderFooterFields settings={settings} onChange={change} isDisabled={isLocked} />
            )}
            <PageRangeFields
              labels={{ start: t("page-numbers.from"), end: t("page-numbers.to") }}
              range={range}
              onChange={(next) => change({ range: next })}
              pageCount={pageCount}
              checks={checks}
              isDisabled={isLocked}
            />
            <NumberField
              label={t("page-numbers.start-number")}
              value={startNumber}
              max={999_999}
              allowDecimals={false}
              isDisabled={isLocked}
              onChange={(number) => change({ startNumber: number })}
              onTypedChange={checks.watch("startNumber")}
            />
          </SettingsForm>
          <OutputNameField name={name} isDisabled={isLocked} />
        </>
      )}
    </ToolPage>
  );
}
