import { useState } from "react";

import { DETAIL_KEYS, type DetailKey, type EditableDetails } from "../../pdf/detailKeys";
import { readDataOutput } from "../../pdf/jobData";
import type { DocumentDetails } from "../../pdf/metadata";
import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { Button } from "../../ui/primitives/Button";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileReading } from "../shared/useFileReading";
import { useOutputName } from "../shared/useOutputName";
import { usePdfFiles } from "../shared/usePdfFiles";
import { useStepJob } from "../shared/useStepJob";
import { useToolJob } from "../shared/useToolJob";
import { DetailsSummary } from "./DetailsSummary";
import {
  editMetadataOperation,
  readMetadataOperation,
  type EditMetadataInput,
  type MetadataMessages,
} from "./operation";
import step from "./step";
import tool from "./tool";

const editing: Execution<EditMetadataInput> = { kind: "local", local: editMetadataOperation };
/** Nothing to set. */
const CLEARING = {};

const MAIN_KEYS = ["title", "author", "subject", "keywords"] as const satisfies readonly DetailKey[];
const OTHER_KEYS = ["creator", "producer"] as const satisfies readonly DetailKey[];

export default function MetadataTool() {
  const { t, text } = useI18n<MetadataMessages>();
  /** Only the fields that the user touched. */
  const [typed, setTyped] = useState<EditableDetails>({});
  const files = usePdfFiles(() => setTyped({}));
  const { source, isSeveral } = files;
  const reading = useFileReading(readMetadataOperation, isSeveral ? null : (source?.file ?? null), readDataOutput<DocumentDetails>);
  const details = isSeveral ? null : reading.data;
  const changed = Object.fromEntries(
    DETAIL_KEYS.filter((key) => typed[key] !== undefined && typed[key] !== (details?.[key] ?? "")).map((key) => [
      key,
      typed[key],
    ]),
  ) as EditableDetails;
  const isChanged = Object.keys(changed).length > 0;

  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_details"));
  const changes = [source, typed, name.fileName];
  const editJob = useToolJob(editing, { changes, hasEdits: isChanged });
  const clearWork = useStepJob(step, {
    tool,
    files: files.items,
    settings: CLEARING,
    outputName: name.fileName,
    changes: [typed],
  });
  const [isClearing, setClearing] = useState(false);
  const isLocked = editJob.isProcessing || clearWork.isLocked;

  function startOver() {
    files.close();
    setTyped({});
    name.reset();
    editJob.reset();
    clearWork.reset();
  }

  function save() {
    if (!source) return;
    clearWork.reset();
    setClearing(false);
    editJob.run({ file: toInputFile(source), details: changed, outputName: name.fileName });
  }

  function clear() {
    if (!source) return;
    editJob.reset();
    setClearing(true);
    clearWork.run();
  }

  const field = (key: DetailKey) => (
    <TextField
      key={key}
      label={t(`metadata.${key}`)}
      value={typed[key] ?? details?.[key] ?? ""}
      onChange={(value) => setTyped((current) => ({ ...current, [key]: value }))}
      isDisabled={isLocked}
    />
  );

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        isSeveral ? (
          <StepAction
            tool={tool}
            work={clearWork}
            label={t("metadata.clear")}
            onRun={() => clearWork.run()}
            doneTitle={t("metadata.cleared")}
            onStartOver={startOver}
          />
        ) : details && (
          <JobAction
            tool={tool}
            job={isClearing ? clearWork.job : editJob}
            label={t("metadata.submit")}
            missing={isChanged ? undefined : t("metadata.error.no-change")}
            onRun={save}
            doneTitle={t(isClearing ? "metadata.cleared" : "metadata.done")}
            onStartOver={startOver}
          />
        )
      }
    >
      <div className="grid min-w-0 gap-2">
        <StepFiles tool={tool} files={files} work={clearWork} onStartOver={startOver} isDisabled={isLocked} />
        {reading.isReading && <StatusLine text={t("metadata.reading")} />}
        {reading.error && <StatusLine tone="error" text={text(reading.error.message)} />}
      </div>
      {isSeveral && (
        <div className="grid gap-2">
          <p>{t("metadata.several")}</p>
          <p className="text-sm text-text-2">{t("metadata.clear-help")}</p>
        </div>
      )}
      {details && (
        <>
          <DetailsSummary details={details} />
          <SettingsForm more={OTHER_KEYS.map(field)}>
            {MAIN_KEYS.map(field)}
            <OutputNameField name={name} isDisabled={isLocked} />
          </SettingsForm>
          <div className="grid justify-items-start gap-2 border-t border-border pt-6">
            <Button onPress={clear} isDisabled={isLocked}>
              {t("metadata.clear")}
            </Button>
            <p className="text-sm text-text-2">{t("metadata.clear-help")}</p>
          </div>
        </>
      )}
    </ToolPage>
  );
}
