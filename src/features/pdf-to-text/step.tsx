import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { readPageChoice } from "../shared/pageChoice";
import { PageChoiceField } from "../shared/PageChoiceField";
import { oneOf, shape, textUpTo } from "../shared/readSettings";
import { defineStep, type StepFormProps } from "../shared/step";
import { pdfToTextOperation, type PdfToTextInput, type PdfToTextMessages } from "./operation";

const execution: Execution<PdfToTextInput> = { kind: "local", local: pdfToTextOperation };
const SEPARATORS = ["blank-line", "rule", "form-feed"] as const satisfies readonly PdfToTextInput["pageSeparator"][];

export interface PdfToTextSettings {
  pageSeparator: PdfToTextInput["pageSeparator"];
  /** As typed. Empty means every page. */
  pages: string;
}

function Form({ settings, onChange, pageCount, isDisabled, preview }: StepFormProps<PdfToTextSettings>) {
  const { t } = useI18n<PdfToTextMessages>();
  return (
    <>
      <p className="text-sm text-text-2">{t("pdf-to-text.help")}</p>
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
            <Select
              label={t("pdf-to-text.separator")}
              value={settings.pageSeparator}
              onChange={(pageSeparator) => onChange({ pageSeparator })}
              isDisabled={isDisabled}
              options={SEPARATORS.map((id) => ({ id, label: t(`pdf-to-text.separator.${id}`) }))}
            />
          </>
        }
      >
        {preview}
      </SettingsForm>
    </>
  );
}

export default defineStep<PdfToTextMessages>()({
  tool: "pdf-to-text",
  initial: (): PdfToTextSettings => ({ pageSeparator: "blank-line", pages: "" }),
  Form,
  execution: () => execution,
  toInput: ({ pageSeparator, pages }, file, { isForAnyFile }) => ({
    file: toInputFile(file),
    pages: isForAnyFile ? undefined : readPageChoice(pages, file.pageCount).pages,
    pageSeparator,
  }),
  output: () => ({ suffix: "", extension: ".txt" }),
  summary: ({ pageSeparator }, t) => t(`pdf-to-text.separator.${pageSeparator}`),
  isSettings: shape<PdfToTextSettings>({ pageSeparator: oneOf(SEPARATORS), pages: textUpTo(0) }),
});
