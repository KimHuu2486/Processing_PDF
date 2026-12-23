import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { readPageChoice } from "../shared/pageChoice";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import type { PdfToPowerPointMessages } from "./operation";
import step, { type PdfToPowerPointSettings } from "./step";
import tool from "./tool";

export default function PdfToPowerPointTool() {
  const { t, locale } = useI18n<PdfToPowerPointMessages>();
  const [settings, setSettings] = useState(() => step.initial(t, locale));
  const change = (next: Partial<PdfToPowerPointSettings>) => setSettings((current) => ({ ...current, ...next }));
  const checks = useFieldChecks();
  const files = usePdfFiles();
  const { source, pageCount } = files;
  const pages = readPageChoice(settings.pages, pageCount ?? 0);
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: "" });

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
          label={t("pdf-to-powerpoint.submit")}
          missing={pageCount !== undefined && pages.hasProblem ? t("core.tool.pages-check") : undefined}
          onRun={() => work.run()}
          doneTitle={t("pdf-to-powerpoint.done", { count: pages.count })}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} hasPages />
      <p className="text-text-2">{t("pdf-to-powerpoint.notice")}</p>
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
