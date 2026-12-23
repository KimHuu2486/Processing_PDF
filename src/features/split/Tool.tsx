import { useMemo, useState } from "react";

import { useI18n } from "../../platform/i18n";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import type { SplitMessages } from "./operation";
import { countFiles, suggestedRanges, suggestedSize, toMethod, type SplitSettings } from "./splitMethod";
import step, { useRangesError } from "./step";
import tool from "./tool";

const suggested = (pageCount: number): SplitSettings => ({
  kind: "ranges",
  ranges: suggestedRanges(pageCount),
  size: suggestedSize(pageCount),
  parity: "both",
});

export default function SplitTool() {
  const { t } = useI18n<SplitMessages>();
  const [chosen, setChosen] = useState(() => suggested(1));
  const checks = useFieldChecks();
  const files = usePdfFiles(({ pageCount }) => setChosen(suggested(pageCount)));
  const { items, source, isSeveral } = files;
  // Ranges are made for one file, so several files start with single pages.
  const settings = useMemo<SplitSettings>(
    () => (isSeveral && chosen.kind === "ranges" ? { ...chosen, kind: "single" } : chosen),
    [isSeveral, chosen],
  );
  const work = useStepJob(step, { tool, files: items, settings, outputName: "", returnsSeveral: true });
  const pageCount = source?.pageCount ?? 1;
  const method = toMethod(settings, pageCount);
  const rangesError = useRangesError(settings, pageCount);

  function missing() {
    if (settings.kind === "ranges") return rangesError;
    if (settings.kind === "every" && checks.hasProblem) return t("core.tool.check-fields");
    if (!isSeveral && settings.kind === "parity" && settings.parity !== "odd" && pageCount === 1) {
      return t("split.error.no-even-pages");
    }
    return undefined;
  }

  function startOver() {
    files.close();
    checks.reset();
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
          label={t("split.submit")}
          missing={missing()}
          onRun={() => work.run()}
          doneTitle={t("split.done", { count: work.job.files.length })}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} />
      {source && (
        <>
          <step.Form
            settings={settings}
            onChange={(next) => setChosen({ ...settings, ...next })}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
          />
          {method && !missing() && (
            <p role="status" className="text-sm text-text-2">
              {t("split.count", { count: items.reduce((sum, item) => sum + countFiles(method, item.pageCount), 0) })}
            </p>
          )}
        </>
      )}
    </ToolPage>
  );
}
