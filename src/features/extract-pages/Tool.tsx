import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { filePages, selectedPages } from "../shared/filePages";
import { toInputFile } from "../shared/inputFile";
import { PageGridScreen } from "../shared/PageGridScreen";
import { useOutputName } from "../shared/useOutputName";
import { usePageGrid } from "../shared/usePageGrid";
import { useToolJob } from "../shared/useToolJob";
import { extractPagesOperation, type ExtractPagesInput, type ExtractPagesMessages } from "./operation";
import tool from "./tool";

const execution: Execution<ExtractPagesInput> = { kind: "local", local: extractPagesOperation };

export default function ExtractPagesTool() {
  const { t } = useI18n<ExtractPagesMessages>();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const input = usePageGrid(() => setSelected(new Set()));
  const { source } = input;
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_extracted"));
  const job = useToolJob(execution, { changes: [selected, name.fileName] });
  const pages = useMemo(() => filePages(source?.pageCount ?? 0), [source]);
  const pageIndices = selectedPages(pages, selected);
  const count = pageIndices.length;

  function startOver() {
    input.close();
    setSelected(new Set());
    name.reset();
    job.reset();
  }

  return (
    <PageGridScreen
      tool={tool}
      input={input}
      pages={pages}
      selected={selected}
      onSelectedChange={(next) => !job.isProcessing && setSelected(next)}
      actions={[]}
      name={name}
      job={job}
      label={count === 0 ? t("extract-pages.submit-empty") : t("extract-pages.submit", { count })}
      missing={count === 0 ? t("extract-pages.error.empty") : undefined}
      onRun={() =>
        source && job.run({ file: toInputFile(source), pageIndices, outputName: name.fileName })
      }
      doneTitle={t("extract-pages.done", { count })}
      onStartOver={startOver}
    />
  );
}
