import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { numberIn, oneOf, shape } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import {
  DEFAULT_FONT_SIZE,
  markdownToPdfOperation,
  txtToPdfOperation,
  type TextToPdfInput,
  type TextToPdfMessages,
} from "./operation";

export const FORMATS = ["txt", "md"] as const;
export type Format = (typeof FORMATS)[number];
const CHOICES = ["auto", ...FORMATS] as const;
const PAGES = ["a4", "letter"] as const;

export interface TextToPdfSettings {
  /** `auto` goes by the name of each file. */
  format: Format | "auto";
  pageSize: (typeof PAGES)[number];
  fontSize: number;
}

export const executions: Record<Format, Execution<TextToPdfInput>> = {
  txt: { kind: "local", local: txtToPdfOperation },
  md: { kind: "local", local: markdownToPdfOperation },
};

export const formatOf = (format: TextToPdfSettings["format"], fileName = ""): Format =>
  format === "auto" ? (/\.(md|markdown)$/i.test(fileName) ? "md" : "txt") : format;

export interface TextToPdfFormProps extends StepFormProps<TextToPdfSettings> {
  /** The name of the only file, which then decides instead of the user. */
  fileName?: string;
}

export function TextToPdfForm({ settings, onChange, checks, isDisabled, preview, fileName }: TextToPdfFormProps) {
  const { t } = useI18n<TextToPdfMessages>();
  const format = fileName === undefined ? settings.format : formatOf(settings.format, fileName);
  const choices = fileName === undefined ? CHOICES : FORMATS;
  return (
    <SettingsForm
      more={
        <>
          <Segmented
            label={t("text-to-pdf.page-size")}
            value={settings.pageSize}
            onChange={(pageSize) => onChange({ pageSize })}
            isDisabled={isDisabled}
            options={PAGES.map((id) => ({ id, label: t(`text-to-pdf.page-size.${id}`) }))}
          />
          <NumberField
            label={t("text-to-pdf.font-size")}
            value={settings.fontSize}
            onChange={(fontSize) => onChange({ fontSize })}
            onTypedChange={checks.watch("fontSize")}
            min={6}
            max={36}
            isDisabled={isDisabled}
          />
        </>
      }
    >
      <div className="grid gap-2">
        <Segmented
          label={t("text-to-pdf.format")}
          value={format}
          onChange={(next) => onChange({ format: next })}
          isDisabled={isDisabled}
          options={choices.map((id) => ({ id, label: t(`text-to-pdf.format.${id}`) }))}
        />
        <p role="status" className="text-sm text-text-2">
          {t(`text-to-pdf.help.${format}`)}
        </p>
      </div>
      {preview}
    </SettingsForm>
  );
}

export default defineStep<TextToPdfMessages>()({
  tool: "text-to-pdf",
  initial: (): TextToPdfSettings => ({ format: "auto", pageSize: "a4", fontSize: DEFAULT_FONT_SIZE }),
  Form: TextToPdfForm,
  execution: ({ format }, file) => executions[formatOf(format, file?.name)],
  open: async (file) => ({ file, needsPassword: false }),
  toInput: ({ pageSize, fontSize }, source, { outputName }) => ({
    file: toInputFile(source),
    pageSize,
    fontSize,
    outputName,
  }),
  output: () => ({ suffix: "", extension: ".pdf" }),
  summary: ({ format, pageSize }, t) =>
    `${t(`text-to-pdf.format.${format}`)}, ${t(`text-to-pdf.page-size.${pageSize}`)}`,
  isSettings: shape<TextToPdfSettings>({
    format: oneOf(CHOICES),
    pageSize: oneOf(PAGES),
    fontSize: numberIn(6, 36),
  }),
});
