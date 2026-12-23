import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PageRangeFields } from "../shared/PageRangeFields";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { splitOperation, type SplitInput, type SplitMessages } from "./operation";
import tool from "./tool";

const execution: Execution<SplitInput> = { kind: "local", local: splitOperation };

export default function SplitTool() {
  const { t } = useI18n<SplitMessages>();
  const [range, setRange] = useState({ start: 1, end: 1 });
  const checks = useFieldChecks();
  const { source, admission, close } = usePdfSource(({ pageCount }) =>
    setRange({ start: 1, end: pageCount }),
  );
  const { start, end } = range;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", `_pages_${start}-${end}`));
  const job = useToolJob(execution, { changes: [source, range, name.fileName] });
  const pageCount = source?.pageCount ?? 0;

  function startOver() {
    close();
    checks.reset();
    name.reset();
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
          missing={
            checks.hasProblem || start > end
              ? t("core.error.page-range", { count: pageCount })
              : undefined
          }
          onRun={() => source && job.run({ file: toInputFile(source), range, outputName: name.fileName })}
          doneTitle={t("split.done", { count: end - start + 1 })}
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
          <PageRangeFields
            labels={{ start: t("split.start"), end: t("split.end") }}
            range={range}
            onChange={setRange}
            pageCount={pageCount}
            checks={checks}
            isDisabled={job.isProcessing}
          />
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
