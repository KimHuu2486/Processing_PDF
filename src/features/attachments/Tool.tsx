import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { JobOutput } from "../../platform/job";
import type { Execution } from "../../platform/runner";
import { FileList } from "../../ui/files/FileList";
import { FilePicker } from "../../ui/files/FilePicker";
import { formatBytes } from "../../ui/lib/format";
import { StatusLine } from "../../ui/primitives/StatusLine";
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
import { AttachedFiles } from "./AttachedFiles";
import {
  addAttachmentsOperation,
  extractAttachmentsOperation,
  type AddAttachmentsInput,
  type AttachmentsMessages,
} from "./operation";
import tool from "./tool";

const execution: Execution<AddAttachmentsInput> = { kind: "local", local: addAttachmentsOperation };
const keepOutput = (output: JobOutput) => output;

export default function AttachmentsTool() {
  const { t, text, locale } = useI18n<AttachmentsMessages>();
  const [added, setAdded] = useState<readonly { id: string; file: File }[]>([]);
  const { source, admission, close } = usePdfSource();
  const reading = useFileReading(extractAttachmentsOperation, source?.file ?? null, keepOutput);
  /** Having no attachment is the usual case here, not a problem. */
  const isWithout = reading.error?.message.key === "attachments.error.none";
  const name = useOutputName(suffixedFileName(source?.file.name ?? "", "_attached"));
  const job = useToolJob(execution, {
    changes: [source, added, name.fileName],
    hasEdits: added.length > 0,
    canReturnSeveral: true,
  });
  const isLocked = job.isProcessing;

  function startOver() {
    close();
    setAdded([]);
    name.reset();
    job.reset();
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        added.length > 0 && (
          <JobAction
            tool={tool}
            job={job}
            label={t("attachments.submit")}
            onRun={() =>
              source &&
              job.run({
                file: toInputFile(source),
                attachments: added.map(({ id, file }) => toInputFile({ file }, id)),
                outputName: name.fileName,
              })
            }
            doneTitle={t("attachments.done", { count: added.length })}
            onStartOver={startOver}
          />
        )
      }
    >
      <div className="grid min-w-0 gap-2">
        {source && <SourceFile source={source} onRemove={startOver} isDisabled={isLocked} />}
        <ToolFiles tool={tool} admission={admission} onFiles={admission.addFiles} hasFiles={source !== null} />
      </div>
      {source && (
        <>
          <section className="grid min-w-0 gap-2">
            <h2 className="font-semibold">{t("attachments.inside")}</h2>
            {reading.isReading && <StatusLine text={t("attachments.reading")} />}
            {isWithout && <p className="text-text-2">{t("attachments.none")}</p>}
            {reading.error && !isWithout && <StatusLine tone="error" text={text(reading.error.message)} />}
            {reading.data && <AttachedFiles files={reading.data.files} />}
            {reading.data?.warnings?.map((warning) => (
              <StatusLine key={warning.key} tone="warning" text={text(warning)} />
            ))}
          </section>
          <section className="grid min-w-0 gap-2">
            <h2 className="font-semibold">{t("attachments.to-add")}</h2>
            <p className="text-sm text-text-2">{t("attachments.add-help")}</p>
            {added.length > 0 && (
              <FileList
                items={added.map(({ id, file }) => ({ id, name: file.name, detail: formatBytes(file.size, locale) }))}
                onRemove={(id) => setAdded((current) => current.filter((item) => item.id !== id))}
                isDisabled={isLocked}
              />
            )}
            <FilePicker
              multiple
              isCollapsed
              isDisabled={isLocked}
              labels={{ choose: t("attachments.add"), add: t("attachments.add") }}
              describeRejection={({ file }) => file.name}
              onFiles={(files) =>
                setAdded((current) => [...current, ...files.map((file) => ({ id: crypto.randomUUID(), file }))])
              }
            />
          </section>
          {added.length > 0 && <OutputNameField name={name} isDisabled={isLocked} />}
        </>
      )}
    </ToolPage>
  );
}
