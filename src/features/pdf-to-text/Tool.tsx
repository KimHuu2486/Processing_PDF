import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { readPageChoice } from "../shared/pageChoice";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import { ExtractedText } from "./ExtractedText";
import type { PdfToTextMessages } from "./operation";
import step, { type PdfToTextSettings } from "./step";
import tool from "./tool";

export default function PdfToTextTool() {
  const { t, locale } = useI18n<PdfToTextMessages>();
  const [settings, setSettings] = useState(() => step.initial(t, locale));
  const change = (next: Partial<PdfToTextSettings>) => setSettings((current) => ({ ...current, ...next }));
  const checks = useFieldChecks();
  const files = usePdfFiles();
  const { source, pageCount } = files;
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: "" });
  const { job } = work;

  function startOver() {
    files.close();
    change({ pages: "" });
    work.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t("pdf-to-text.submit")}
          missing={
            pageCount !== undefined && readPageChoice(settings.pages, pageCount).hasProblem
              ? t("core.tool.pages-check")
              : undefined
          }
          onRun={() => work.run()}
          doneTitle={t("pdf-to-text.done")}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      {source && (
        <step.Form
          settings={settings}
          onChange={change}
          pageCount={pageCount}
          checks={checks}
          isDisabled={work.isLocked}
          preview={
            !work.isSeveral &&
            job.status === "done" && (
              <ExtractedText key={job.files[0].url} file={job.files[0].blob} onCopied={job.markSaved} />
            )
          }
        />
      )}
    </ToolPage>
  );
}
