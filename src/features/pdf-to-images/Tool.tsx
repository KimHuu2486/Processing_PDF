import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { readPageChoice } from "../shared/pageChoice";
import { routeOptionOrNone } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { usePdfFiles } from "../shared/usePdfFiles";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useStepJob } from "../shared/useStepJob";
import type { PdfToImagesMessages } from "./operation";
import step, { executions, FORMATS, MODES, type PdfToImagesSettings } from "./step";
import tool from "./tool";

export default function PdfToImagesTool() {
  const { t } = useI18n<PdfToImagesMessages>();
  const [settings, setSettings] = useState<PdfToImagesSettings>(() => ({
    ...step.initial(t, "vi"),
    mode: routeOptionOrNone("mode", MODES) ?? "pages",
    format: routeOptionOrNone("format", FORMATS) ?? "jpg",
  }));
  const change = (next: Partial<PdfToImagesSettings>) => setSettings((current) => ({ ...current, ...next }));
  const checks = useFieldChecks();
  const files = usePdfFiles();
  const { source, pageCount } = files;
  usePreparedOperations(executions);
  // A single file can become many pictures as well.
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: "", returnsSeveral: true });
  const { mode } = settings;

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
          label={t(`pdf-to-images.submit.${mode}`)}
          missing={
            pageCount !== undefined && readPageChoice(settings.pages, pageCount).hasProblem
              ? t("core.tool.pages-check")
              : undefined
          }
          onRun={() => work.run()}
          doneTitle={t(`pdf-to-images.done.${mode}`, { count: work.job.files.length })}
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
        />
      )}
    </ToolPage>
  );
}
