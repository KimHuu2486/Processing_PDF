import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { readPageChoice } from "../shared/pageChoice";
import { oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import {
  grayscaleOperation,
  invertOperation,
  type PageColorsInput,
  type PageColorsMessages,
} from "./operation";

export const MODES = ["grayscale", "invert"] as const;
export type Mode = (typeof MODES)[number];

export interface PageColorsSettings {
  mode: Mode;
  /** As typed. Empty means every page. */
  pages: string;
}

export const executions: Record<Mode, Execution<PageColorsInput>> = {
  grayscale: { kind: "local", local: grayscaleOperation },
  invert: { kind: "local", local: invertOperation },
};

function Form({ settings, onChange, isDisabled }: StepFormProps<PageColorsSettings>) {
  const { t } = useI18n<PageColorsMessages>();
  return (
    <div className="grid gap-2">
      <Segmented
        label={t("page-colors.mode")}
        value={settings.mode}
        onChange={(mode) => onChange({ mode })}
        isDisabled={isDisabled}
        options={MODES.map((id) => ({ id, label: t(`page-colors.mode.${id}`) }))}
      />
      <p role="status" className="text-sm text-text-2">
        {t(`page-colors.${settings.mode}-notice`)}
      </p>
    </div>
  );
}

export default defineStep<PageColorsMessages>()({
  tool: "page-colors",
  initial: (): PageColorsSettings => ({ mode: "grayscale", pages: "" }),
  Form,
  execution: ({ mode }) => executions[mode],
  toInput: ({ pages }, file, { outputName, isForAnyFile }) => ({
    file: toInputFile(file),
    pages: isForAnyFile ? undefined : readPageChoice(pages, file.pageCount).pages,
    outputName,
  }),
  output: ({ mode }) => ({ suffix: mode === "invert" ? "_inverted" : "_gray", extension: ".pdf" }),
  summary: ({ mode }, t) => t(`page-colors.mode.${mode}`),
  isSettings: shape<PageColorsSettings>({ mode: oneOf(MODES), pages: textUpTo(0) }),
});
