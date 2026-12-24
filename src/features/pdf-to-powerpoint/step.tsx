import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { readPageChoice } from "../shared/pageChoice";
import { PageChoiceField } from "../shared/PageChoiceField";
import { oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import {
  DEFAULT_SLIDE_DPI,
  pdfToPowerPointOperation,
  type PdfToPowerPointInput,
  type PdfToPowerPointMessages,
} from "./operation";

const execution: Execution<PdfToPowerPointInput> = { kind: "local", local: pdfToPowerPointOperation };
const SHARPNESS = { standard: DEFAULT_SLIDE_DPI, high: 250 } as const;
const LEVELS = ["standard", "high"] as const;

export interface PdfToPowerPointSettings {
  sharpness: keyof typeof SHARPNESS;
  /** As typed. Empty means every page. */
  pages: string;
}

function Form({ settings, onChange, pageCount, isDisabled }: StepFormProps<PdfToPowerPointSettings>) {
  const { t } = useI18n<PdfToPowerPointMessages>();
  return (
    <SettingsForm
      more={
        <>
          {pageCount !== undefined && (
            <PageChoiceField
              text={settings.pages}
              onChange={(pages) => onChange({ pages })}
              pageCount={pageCount}
              isDisabled={isDisabled}
            />
          )}
          <Segmented
            label={t("pdf-to-powerpoint.sharpness")}
            value={settings.sharpness}
            onChange={(sharpness) => onChange({ sharpness })}
            isDisabled={isDisabled}
            options={LEVELS.map((id) => ({ id, label: t(`pdf-to-powerpoint.sharpness.${id}`) }))}
          />
        </>
      }
    >
      {null}
    </SettingsForm>
  );
}

export default defineStep<PdfToPowerPointMessages>()({
  tool: "pdf-to-powerpoint",
  initial: (): PdfToPowerPointSettings => ({ sharpness: "standard", pages: "" }),
  Form,
  execution: () => execution,
  toInput: ({ sharpness, pages }, file, { isForAnyFile }) => ({
    file: toInputFile(file),
    pages: isForAnyFile ? undefined : readPageChoice(pages, file.pageCount).pages,
    dpi: SHARPNESS[sharpness],
  }),
  output: () => ({ suffix: "", extension: ".pptx" }),
  summary: ({ sharpness }, t) => t(`pdf-to-powerpoint.sharpness.${sharpness}`),
  isSettings: shape<PdfToPowerPointSettings>({ sharpness: oneOf(LEVELS), pages: textUpTo(0) }),
});
