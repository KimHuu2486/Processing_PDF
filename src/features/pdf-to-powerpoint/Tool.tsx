import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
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
import {
  DEFAULT_SLIDE_DPI,
  pdfToPowerPointOperation,
  type PdfToPowerPointInput,
  type PdfToPowerPointMessages,
} from "./operation";
import tool from "./tool";

const execution: Execution<PdfToPowerPointInput> = { kind: "local", local: pdfToPowerPointOperation };
const SHARPNESS = { standard: DEFAULT_SLIDE_DPI, high: 250 } as const;

export default function PdfToPowerPointTool() {
  const { t } = useI18n<PdfToPowerPointMessages>();
  const [sharpness, setSharpness] = useState<keyof typeof SHARPNESS>("standard");
  const { source, admission, close } = usePdfSource();
  const pageCount = source?.pageCount ?? 0;
  const pages = usePageChoice(pageCount);
  const job = useToolJob(execution, { changes: [source, sharpness, pages.text] });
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
          label={t("pdf-to-powerpoint.submit")}
          missing={pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() =>
            source && job.run({ file: toInputFile(source), pages: pages.pages, dpi: SHARPNESS[sharpness] })
          }
          doneTitle={t("pdf-to-powerpoint.done", { count: pages.count })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      <p className="text-text-2">{t("pdf-to-powerpoint.notice")}</p>
      {source && (
        <SettingsForm
          more={
            <>
              <PageChoiceField choice={pages} pageCount={pageCount} isDisabled={isLocked} />
              <Segmented
                label={t("pdf-to-powerpoint.sharpness")}
                value={sharpness}
                onChange={setSharpness}
                isDisabled={isLocked}
                options={[
                  { id: "standard", label: t("pdf-to-powerpoint.sharpness.standard") },
                  { id: "high", label: t("pdf-to-powerpoint.sharpness.high") },
                ]}
              />
            </>
          }
        >
          {null}
        </SettingsForm>
      )}
    </ToolPage>
  );
}
