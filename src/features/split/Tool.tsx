import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { parsePageRanges } from "../../ui/primitives/pageRange";
import { Segmented } from "../../ui/primitives/Segmented";
import { TextField } from "../../ui/primitives/TextField";
import { useStrings } from "../../ui/uiContext";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { splitFilesOperation, type SplitFilesInput, type SplitMessages } from "./operation";
import { countFiles, suggestedRanges, suggestedSize, toMethod, type SplitSettings } from "./splitMethod";
import tool from "./tool";

const execution: Execution<SplitFilesInput> = { kind: "local", local: splitFilesOperation };

const METHODS = ["ranges", "single", "every", "parity"] as const;
const PARITIES = ["both", "odd", "even"] as const;

const suggested = (pageCount: number): SplitSettings => ({
  kind: "ranges",
  ranges: suggestedRanges(pageCount),
  size: suggestedSize(pageCount),
  parity: "both",
});

export default function SplitTool() {
  const { t } = useI18n<SplitMessages>();
  const strings = useStrings();
  const [settings, setSettings] = useState(() => suggested(1));
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(({ pageCount }) => setSettings(suggested(pageCount)));
  const job = useToolJob(execution, { changes: [source, settings], canReturnSeveral: true });
  const pageCount = source?.pageCount ?? 1;
  const method = toMethod(settings, pageCount);
  const change = (next: Partial<SplitSettings>) => setSettings({ ...settings, ...next });

  function rangesError() {
    const result = parsePageRanges(settings.ranges, pageCount);
    if (result.ok) return undefined;
    if (result.reason === "outside") return strings.rangeOutside(result.page, pageCount);
    return result.reason === "empty" ? t("split.error.no-ranges") : strings.rangeSyntax;
  }

  function missing() {
    if (settings.kind === "ranges") return rangesError();
    if (settings.kind === "every" && checks.hasProblem) return t("core.tool.check-fields");
    if (settings.kind === "parity" && settings.parity !== "odd" && pageCount === 1) {
      return t("split.error.no-even-pages");
    }
    return undefined;
  }

  function startOver() {
    close();
    checks.reset();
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
          label={t("split.submit")}
          missing={missing()}
          onRun={() => source && method && job.run({ file: toInputFile(source), method })}
          doneTitle={t("split.done", { count: job.files.length })}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={job.isProcessing} />}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={source !== null}
        />
      </div>
      {source && (
        <>
          <Segmented
            label={t("split.method")}
            value={settings.kind}
            onChange={(kind) => {
              checks.reset();
              change({ kind });
            }}
            isDisabled={job.isProcessing}
            options={METHODS.map((id) => ({ id, label: t(`split.method.${id}`) }))}
          />
          {settings.kind === "ranges" && (
            <TextField
              label={t("split.ranges")}
              value={settings.ranges}
              onChange={(ranges) => change({ ranges })}
              help={t("split.ranges-help")}
              error={rangesError()}
              isDisabled={job.isProcessing}
            />
          )}
          {settings.kind === "every" && (
            <NumberField
              label={t("split.every")}
              value={settings.size}
              min={1}
              max={pageCount}
              allowDecimals={false}
              onChange={(size) => change({ size })}
              onTypedChange={checks.watch("size")}
              isDisabled={job.isProcessing}
            />
          )}
          {settings.kind === "parity" && (
            <Segmented
              label={t("split.parity")}
              value={settings.parity}
              onChange={(parity) => change({ parity })}
              isDisabled={job.isProcessing}
              options={PARITIES.map((id) => ({ id, label: t(`split.parity.${id}`) }))}
            />
          )}
          {method && !missing() && (
            <p role="status" className="text-sm text-text-2">
              {t("split.count", { count: countFiles(method, pageCount) })}
            </p>
          )}
        </>
      )}
    </ToolPage>
  );
}
