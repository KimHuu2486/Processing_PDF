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
import { SourceFile } from "../shared/SourceFile";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFileReading } from "../shared/useFileReading";
import { useOutputName } from "../shared/useOutputName";
import { usePdfSource } from "../shared/usePdfSource";
import { useToolJob } from "../shared/useToolJob";
import { DetailsSummary } from "./DetailsSummary";
import {
  clearMetadataOperation,
  editMetadataOperation,
  readMetadataOperation,
  type ClearMetadataInput,
  type EditMetadataInput,
  type MetadataMessages,
} from "./operation";
import tool from "./tool";

const editing: Execution<EditMetadataInput> = { kind: "local", local: editMetadataOperation };
const clearing: Execution<ClearMetadataInput> = { kind: "local", local: clearMetadataOperation };

const MAIN_KEYS = ["title", "author", "subject", "keywords"] as const satisfies readonly DetailKey[];
const OTHER_KEYS = ["creator", "producer"] as const satisfies readonly DetailKey[];

export default function MetadataTool() {
  const { t, text } = useI18n<MetadataMessages>();
  /** Only the fields that the user touched. */
  const [typed, setTyped] = useState<EditableDetails>({});
  const { source, admission, close } = usePdfSource(() => setTyped({}));
  const reading = useFileReading(readMetadataOperation, source?.file ?? null, readDataOutput<DocumentDetails>);
  const details = reading.data;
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
  const clearJob = useToolJob(clearing, { changes });
  const [isClearing, setClearing] = useState(false);
  const isLocked = editJob.isProcessing || clearJob.isProcessing;

  function startOver() {
    close();
    setTyped({});
    name.reset();
    editJob.reset();
    clearJob.reset();
  }

  function save() {
    if (!source) return;
    clearJob.reset();
    setClearing(false);
    editJob.run({ file: toInputFile(source), details: changed, outputName: name.fileName });
  }

  function clear() {
    if (!source) return;
    editJob.reset();
    setClearing(true);
    clearJob.run({ file: toInputFile(source), outputName: name.fileName });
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
        details && (
          <JobAction
            tool={tool}
            job={isClearing ? clearJob : editJob}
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
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
        {reading.isReading && <StatusLine text={t("metadata.reading")} />}
        {reading.error && <StatusLine tone="error" text={text(reading.error.message)} />}
      </div>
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
