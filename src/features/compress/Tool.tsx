import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { formatBytes, formatPercent } from "../../ui/lib/format";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone } from "../shared/routeParam";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { compressOperation, type CompressInput, type CompressMessages } from "./operation";
import tool from "./tool";

const execution: Execution<CompressInput> = { kind: "local", local: compressOperation };

/** From the least to the most loss. */
const LEVELS = ["lossless", "light", "balanced", "strong"] as const satisfies readonly CompressInput["level"][];

export default function CompressTool() {
  const { t, locale } = useI18n<CompressMessages>();
  const [level, setLevel] = useState<CompressInput["level"]>(() => routeOptionOrNone("mode", LEVELS) ?? "balanced");
  const { source, admission, close } = usePdfSource();
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_compressed"));
  const job = useToolJob(execution, { changes: [source, level, name.fileName] });

  function startOver() {
    close();
    name.reset();
    job.reset();
  }

  function doneTitle() {
    const before = source?.file.size ?? 0;
    const after = job.files[0]?.size ?? before;
    if (after >= before) return t("compress.unchanged");
    return t("compress.done", {
      before: formatBytes(before, locale),
      after: formatBytes(after, locale),
      saving: formatPercent(Math.max(1, Math.floor((1 - after / before) * 100)), locale),
    });
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("compress.submit")}
          onRun={() => source && job.run({ file: toInputFile(source), level, outputName: name.fileName })}
          doneTitle={doneTitle()}
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={job.isProcessing} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          <div className="grid gap-2">
            <Segmented
              label={t("compress.level")}
              value={level}
              onChange={setLevel}
              isDisabled={job.isProcessing}
              options={LEVELS.map((id) => ({ id, label: t(`compress.level.${id}`) }))}
            />
            <p role="status" className="text-sm text-text-2">
              {t(`compress.help.${level}`)} {t("compress.help")}
            </p>
          </div>
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
