import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { parsePageRanges } from "../../ui/primitives/pageRange";
import { Segmented } from "../../ui/primitives/Segmented";
import { TextField } from "../../ui/primitives/TextField";
import { useStrings } from "../../ui/uiContext";
import { toInputFile } from "../shared/inputFile";
import { oneOf, shape, textUpTo, wholeNumberIn } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { splitFilesOperation, type SplitFilesInput, type SplitMessages } from "./operation";
import { toMethod, type SplitSettings } from "./splitMethod";

const execution: Execution<SplitFilesInput> = { kind: "local", local: splitFilesOperation };
const METHODS = ["ranges", "single", "every", "parity"] as const;
/** Ranges belong to one file. */
const METHODS_FOR_ANY = ["single", "every", "parity"] as const;
const PARITIES = ["both", "odd", "even"] as const;
const MAX_SIZE = 9999;

/** What is wrong with the typed ranges. */
export function useRangesError({ ranges }: SplitSettings, pageCount: number): string | undefined {
  const { t } = useI18n<SplitMessages>();
  const strings = useStrings();
  const result = parsePageRanges(ranges, pageCount);
  if (result.ok) return undefined;
  if (result.reason === "outside") return strings.rangeOutside(result.page, pageCount);
  return result.reason === "empty" ? t("split.error.no-ranges") : strings.rangeSyntax;
}

function Form({ settings, onChange, pageCount, checks, isDisabled }: StepFormProps<SplitSettings>) {
  const { t } = useI18n<SplitMessages>();
  const rangesError = useRangesError(settings, pageCount ?? 1);
  const methods = pageCount === undefined ? METHODS_FOR_ANY : METHODS;
  return (
    <>
      <Segmented
        label={t("split.method")}
        value={settings.kind}
        onChange={(kind) => {
          checks.reset();
          onChange({ kind });
        }}
        isDisabled={isDisabled}
        options={methods.map((id) => ({ id, label: t(`split.method.${id}`) }))}
      />
      {settings.kind === "ranges" && (
        <TextField
          label={t("split.ranges")}
          value={settings.ranges}
          onChange={(ranges) => onChange({ ranges })}
          help={t("split.ranges-help")}
          error={rangesError}
          isDisabled={isDisabled}
        />
      )}
      {settings.kind === "every" && (
        <NumberField
          label={t("split.every")}
          value={settings.size}
          min={1}
          max={pageCount ?? MAX_SIZE}
          allowDecimals={false}
          onChange={(size) => onChange({ size })}
          onTypedChange={checks.watch("size")}
          isDisabled={isDisabled}
        />
      )}
      {settings.kind === "parity" && (
        <Segmented
          label={t("split.parity")}
          value={settings.parity}
          onChange={(parity) => onChange({ parity })}
          isDisabled={isDisabled}
          options={PARITIES.map((id) => ({ id, label: t(`split.parity.${id}`) }))}
        />
      )}
    </>
  );
}

export default defineStep<SplitMessages>()({
  tool: "split",
  initial: (): SplitSettings => ({ kind: "single", ranges: "", size: 10, parity: "both" }),
  Form,
  execution: () => execution,
  toInput: (settings, source) => ({
    file: toInputFile(source),
    // Ranges that cannot be read are refused by the operation, with its own words.
    method: toMethod(settings, source.pageCount) ?? { kind: "ranges", ranges: [] },
  }),
  output: () => ({ suffix: "", extension: ".pdf" }),
  summary: ({ kind, size, parity }, t) => {
    if (kind === "every") return `${t("split.every")}: ${size}`;
    return kind === "parity" ? t(`split.parity.${parity}`) : t(`split.method.${kind}`);
  },
  isSettings: shape<SplitSettings>({
    kind: oneOf(METHODS_FOR_ANY),
    ranges: textUpTo(0),
    size: wholeNumberIn(1, MAX_SIZE),
    parity: oneOf(PARITIES),
  }),
});
