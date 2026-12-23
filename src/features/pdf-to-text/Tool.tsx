import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Select } from "../../ui/primitives/Select";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { PageChoiceField } from "../shared/PageChoiceField";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { usePageChoice } from "../shared/usePageChoice";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { ExtractedText } from "./ExtractedText";
import { pdfToTextOperation, type PdfToTextInput, type PdfToTextMessages } from "./operation";
import tool from "./tool";

const execution: Execution<PdfToTextInput> = { kind: "local", local: pdfToTextOperation };
const SEPARATORS = ["blank-line", "rule", "form-feed"] as const satisfies readonly PdfToTextInput["pageSeparator"][];

export default function PdfToTextTool() {
  const { t } = useI18n<PdfToTextMessages>();
  const [pageSeparator, setPageSeparator] = useState<PdfToTextInput["pageSeparator"]>("blank-line");
  const { source, admission, close } = usePdfSource();
  const pageCount = source?.pageCount ?? 0;
  const pages = usePageChoice(pageCount);
  const job = useToolJob(execution, { changes: [source, pageSeparator, pages.text] });
  const isLocked = job.isProcessing;

  function startOver() {
    close();
    pages.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("pdf-to-text.submit")}
          missing={pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() => source && job.run({ file: toInputFile(source), pages: pages.pages, pageSeparator })}
          doneTitle={t("pdf-to-text.done")}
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
          <p className="text-sm text-text-2">{t("pdf-to-text.help")}</p>
          <SettingsForm
            more={
              <>
                <PageChoiceField choice={pages} pageCount={pageCount} isDisabled={isLocked} />
                <Select
                  label={t("pdf-to-text.separator")}
                  value={pageSeparator}
                  onChange={setPageSeparator}
                  isDisabled={isLocked}
                  options={SEPARATORS.map((id) => ({ id, label: t(`pdf-to-text.separator.${id}`) }))}
                />
              </>
            }
          >
            {job.status === "done" && (
              <ExtractedText key={job.files[0].url} file={job.files[0].blob} onCopied={job.markSaved} />
            )}
          </SettingsForm>
        </>
      )}
    </ToolPage>
  );
}
