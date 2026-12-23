import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Segmented } from "../../ui/primitives/Segmented";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { type FlattenInput, type FlattenMessages, flattenOperation } from "./operation";
import tool from "./tool";

const execution: Execution<FlattenInput> = { kind: "local", local: flattenOperation };

type Kind = "both" | "fields" | "annotations";

export default function FlattenTool() {
  const { t } = useI18n<FlattenMessages>();
  const { source, admission, close } = usePdfSource();
  const [kind, setKind] = useState<Kind>("both");
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_flattened"));
  const job = useToolJob(execution, { changes: [source, kind, name.fileName] });

  function startOver() {
    close();
    setKind("both");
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
          label={t("flatten.submit")}
          onRun={() =>
            source &&
            job.run({
              file: toInputFile(source),
              fields: kind !== "annotations",
              annotations: kind !== "fields",
              outputName: name.fileName,
            })
          }
          doneTitle={t("flatten.done")}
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
          <Segmented
            label={t("flatten.what")}
            value={kind}
            onChange={setKind}
            isDisabled={job.isProcessing}
            options={[
              { id: "both", label: t("flatten.both") },
              { id: "fields", label: t("flatten.fields") },
              { id: "annotations", label: t("flatten.annotations") },
            ]}
          />
          <p className="text-sm text-text-2">{t("flatten.note")}</p>
          <OutputNameField name={name} isDisabled={job.isProcessing} />
        </>
      )}
    </ToolPage>
  );
}
