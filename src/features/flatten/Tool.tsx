import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { OutputNameField } from "../shared/OutputNameField";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOutputName } from "../shared/useOutputName";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import type { FlattenMessages } from "./operation";
import step, { type FlattenSettings } from "./step";
import tool from "./tool";

const START: FlattenSettings = { kind: "both" };

export default function FlattenTool() {
  const { t } = useI18n<FlattenMessages>();
  const files = usePdfFiles();
  const { source, isSeveral } = files;
  const [settings, setSettings] = useState(START);
  const checks = useFieldChecks();
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_flattened"));
  const work = useStepJob(step, { tool, files: files.items, settings, outputName: name.fileName });

  function startOver() {
    files.close();
    setSettings(START);
    name.reset();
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
          label={t("flatten.submit")}
          onRun={() => work.run()}
          doneTitle={t("flatten.done")}
          onStartOver={startOver}
        />
      }
    >
      <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} />
      {source && (
        <>
          <step.Form
            settings={settings}
            onChange={(next) => setSettings((current) => ({ ...current, ...next }))}
            pageCount={files.pageCount}
            checks={checks}
            isDisabled={work.isLocked}
          />
          {!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
