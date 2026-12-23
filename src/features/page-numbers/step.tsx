import { useEffect, useEffectEvent } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "../shared/inputFile";
import { PageRangeFields } from "../shared/PageRangeFields";
import { flag, numberIn, oneOf, shape, textUpTo, wholeNumberIn } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { mmToPoints } from "../shared/units";
import { HeaderFooterFields } from "./HeaderFooterFields";
import { MoreNumberFields, NumberFields } from "./NumberFields";
import { formatNumber, NUMBER_STYLES } from "./numberStyles";
import {
  headerFooterOperation,
  numberPagesOperation,
  POSITIONS,
  type HeaderFooterInput,
  type NumberPagesInput,
  type PageNumbersMessages,
} from "./operation";
import { defaults, hasDate, hasStyleProblem, type Mode, type Settings, templateOf, textsOf } from "./settings";
import { localDate, toOperationTexts } from "./tokens";

export const MODES = ["numbers", "header-footer"] as const;

const executions: Record<Mode, Execution<NumberPagesInput | HeaderFooterInput>> = {
  numbers: { kind: "local", local: numberPagesOperation },
  "header-footer": { kind: "local", local: headerFooterOperation },
};

function Form({ settings, onChange, pageCount, checks, isDisabled, preview }: StepFormProps<Settings>) {
  const { t } = useI18n<PageNumbersMessages>();
  const { mode, fontSize, facingPages } = settings;
  const isNumbering = mode === "numbers";
  const isForAnyFile = pageCount === undefined;
  const forgetRange = useEffectEvent(() => {
    checks.watch("start")(1);
    checks.watch("end")(1);
  });
  useEffect(() => {
    // Fields that are gone must not keep the tool from running.
    if (isForAnyFile) forgetRange();
  }, [isForAnyFile]);

  return (
    <>
      <Segmented
        label={t("page-numbers.mode")}
        value={mode}
        onChange={(next) => onChange({ mode: next })}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`page-numbers.mode.${id}`) }))}
      />
      {preview}
      <SettingsForm
        more={
          <>
            {isNumbering && <MoreNumberFields settings={settings} onChange={onChange} isDisabled={isDisabled} />}
            {!isNumbering && hasDate(settings) && (
              <TextField
                label={t("page-numbers.date")}
                help={t("page-numbers.date-help")}
                type="date"
                value={settings.date}
                onChange={(date) => onChange({ date })}
                isDisabled={isDisabled}
              />
            )}
            <div className="grid gap-4 @lg:grid-cols-2">
              <NumberField
                label={t("page-numbers.font-size")}
                value={fontSize}
                min={4}
                max={72}
                isDisabled={isDisabled}
                onChange={(size) => onChange({ fontSize: size })}
                onTypedChange={checks.watch("fontSize")}
              />
              <NumberField
                label={t("page-numbers.margin")}
                value={settings.marginMm}
                max={50}
                isDisabled={isDisabled}
                onChange={(marginMm) => onChange({ marginMm })}
                onTypedChange={checks.watch("margin")}
              />
            </div>
            <Checkbox
              label={t("page-numbers.facing")}
              help={t("page-numbers.facing-help")}
              isSelected={facingPages}
              onChange={(isFacing) => onChange({ facingPages: isFacing })}
              isDisabled={isDisabled}
            />
          </>
        }
      >
        {isNumbering ? (
          <NumberFields settings={settings} onChange={onChange} isDisabled={isDisabled} />
        ) : (
          <HeaderFooterFields settings={settings} onChange={onChange} isDisabled={isDisabled} />
        )}
        {!isForAnyFile && (
          <PageRangeFields
            labels={{ start: t("page-numbers.from"), end: t("page-numbers.to") }}
            range={settings.range}
            onChange={(range) => onChange({ range })}
            pageCount={pageCount}
            checks={checks}
            isDisabled={isDisabled}
          />
        )}
        <NumberField
          label={t("page-numbers.start-number")}
          value={settings.startNumber}
          max={999_999}
          allowDecimals={false}
          isDisabled={isDisabled}
          onChange={(startNumber) => onChange({ startNumber })}
          onTypedChange={checks.watch("startNumber")}
        />
      </SettingsForm>
    </>
  );
}

const edge = shape({ left: textUpTo(500), center: textUpTo(500), right: textUpTo(500) });
const anyDate = textUpTo(10);

export default defineStep<PageNumbersMessages>()({
  tool: "page-numbers",
  initial: (_, locale) => defaults(locale),
  Form,
  execution: ({ mode }) => executions[mode],
  toInput: (settings, file, { outputName, isForAnyFile, locale }) => {
    const { startNumber, facingPages, fontSize } = settings;
    const common = {
      file: toInputFile(file),
      range: isForAnyFile ? { start: 1, end: file.pageCount } : settings.range,
      startNumber,
      facingPages,
      fontSize,
      margin: mmToPoints(settings.marginMm),
      outputName,
    };
    return settings.mode === "numbers"
      ? { ...common, template: templateOf(settings), style: settings.style, position: settings.position }
      : {
          ...common,
          header: toOperationTexts(settings.header),
          footer: toOperationTexts(settings.footer),
          date: settings.date || localDate(),
          locale,
        };
  },
  output: () => ({ suffix: "_numbered", extension: ".pdf" }),
  problem: (settings, t) => {
    if (settings.mode === "numbers") {
      return hasStyleProblem(settings) ? t("page-numbers.error.style-range") : undefined;
    }
    return textsOf(settings).some((text) => text.trim()) ? undefined : t("page-numbers.error.empty");
  },
  summary: (settings, t) =>
    settings.mode === "numbers"
      ? t("page-numbers.summary", {
          position: t(`page-numbers.position.${settings.position}`),
          number: formatNumber(Math.max(1, settings.startNumber), settings.style),
        })
      : textsOf(settings).filter((text) => text.trim()).join(" · "),
  isSettings: shape<Settings>({
    mode: oneOf(MODES),
    range: shape({ start: wholeNumberIn(1, 1), end: wholeNumberIn(1, 1) }),
    startNumber: wholeNumberIn(0, 999_999),
    facingPages: flag,
    fontSize: numberIn(4, 72),
    marginMm: numberIn(0, 50),
    position: oneOf(POSITIONS),
    style: oneOf(NUMBER_STYLES),
    prefix: textUpTo(200),
    suffix: textUpTo(200),
    withTotal: flag,
    header: edge,
    footer: edge,
    date: (value): value is string => anyDate(value) && /^(\d{4}-\d{2}-\d{2})?$/.test(value),
  }),
});
