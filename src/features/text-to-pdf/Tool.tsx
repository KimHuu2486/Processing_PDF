import { useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Execution } from "../../platform/runner";
import { NumberField } from "../../ui/primitives/NumberField";
import { Segmented } from "../../ui/primitives/Segmented";
import { SettingsForm } from "../../ui/primitives/SettingsPanel";
import { TextArea } from "../../ui/primitives/TextArea";
import { toInputFile } from "../shared/inputFile";
import { JobAction } from "../shared/JobAction";
import { OutputNameField } from "../shared/OutputNameField";
import { PlainFile } from "../shared/PlainFile";
import { routeOptionOrNone } from "../shared/routeParam";
import { ToolFiles } from "../shared/ToolFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useFileAdmission } from "../shared/useFileAdmission";
import { useOutputName } from "../shared/useOutputName";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useToolJob } from "../shared/useToolJob";
import {
  DEFAULT_FONT_SIZE,
  markdownToPdfOperation,
  PAGE_SIZES,
  txtToPdfOperation,
  type TextToPdfInput,
  type TextToPdfMessages,
} from "./operation";
import tool from "./tool";

const FORMATS = ["txt", "md"] as const;
type Format = (typeof FORMATS)[number];
type PageSize = keyof typeof PAGE_SIZES;

const executions: Record<Format, Execution<TextToPdfInput>> = {
  txt: { kind: "local", local: txtToPdfOperation },
  md: { kind: "local", local: markdownToPdfOperation },
};
const isMarkdown = (name: string) => /\.(md|markdown)$/i.test(name);

export default function TextToPdfTool() {
  const { t } = useI18n<TextToPdfMessages>();
  const [from, setFrom] = useState<"file" | "typed">("file");
  const [file, setFile] = useState<File | null>(null);
  const [typed, setTyped] = useState("");
  /** Chosen by the user; otherwise the name of the file decides. */
  const [chosenFormat, setChosenFormat] = useState<Format | undefined>(() => routeOptionOrNone("format", FORMATS));
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const checks = useFieldChecks();
  const admission = useFileAdmission({
    kind: "other",
    parse: async (opened: File) => ({ file: opened }),
    onAccepted: ([opened]) => setFile(opened.file),
  });

  const isTyping = from === "typed";
  const format = chosenFormat ?? (!isTyping && file && isMarkdown(file.name) ? "md" : "txt");
  const sourceName = isTyping ? t("text-to-pdf.typed-name") : (file?.name ?? "");
  const name = useOutputName(suffixedFileName(`${sourceName}${isTyping ? ".txt" : ""}`, ""));
  usePreparedOperations(executions);
  const job = useToolJob(executions[format], {
    changes: [from, file, typed, format, pageSize, fontSize, name.fileName],
    hasEdits: isTyping && typed !== "",
  });
  const isLocked = job.isProcessing;
  const hasSource = isTyping || file !== null;

  function startOver() {
    admission.reset();
    setFile(null);
    setTyped("");
    setChosenFormat(undefined);
    checks.reset();
    name.reset();
    job.reset();
  }

  function missing() {
    if (isTyping && !typed.trim()) return t("text-to-pdf.type-first");
    return checks.hasProblem ? t("text-to-pdf.font-size-check") : undefined;
  }

  function run() {
    const source = isTyping ? new File([typed], `${sourceName}.txt`, { type: "text/plain" }) : file;
    if (source) job.run({ file: toInputFile({ file: source }), pageSize, fontSize, outputName: name.fileName });
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!hasSource}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={t("text-to-pdf.submit")}
          missing={missing()}
          onRun={run}
          doneTitle={t("text-to-pdf.done")}
          onStartOver={startOver}
        />
      }
    >
      {!file && (
        <Segmented
          label={t("text-to-pdf.from")}
          value={from}
          onChange={setFrom}
          isDisabled={isLocked}
          options={[
            { id: "file", label: t("text-to-pdf.from.file") },
            { id: "typed", label: t("text-to-pdf.from.typed") },
          ]}
        />
      )}
      {isTyping ? (
        <TextArea
          label={t("text-to-pdf.typed")}
          value={typed}
          onChange={setTyped}
          isDisabled={isLocked}
          rows={10}
        />
      ) : (
        <div className="grid min-w-0 gap-2">
          {file && <PlainFile file={file} onRemove={startOver} isDisabled={isLocked} />}
          <ToolFiles
            tool={tool}
            admission={admission}
            onFiles={admission.addFiles}
            hasFiles={file !== null}
            types={t("text-to-pdf.types")}
          />
        </div>
      )}
      {hasSource && (
        <SettingsForm
          more={
            <>
              <Segmented
                label={t("text-to-pdf.page-size")}
                value={pageSize}
                onChange={setPageSize}
                isDisabled={isLocked}
                options={[
                  { id: "a4", label: t("text-to-pdf.page-size.a4") },
                  { id: "letter", label: t("text-to-pdf.page-size.letter") },
                ]}
              />
              <NumberField
                label={t("text-to-pdf.font-size")}
                value={fontSize}
                onChange={setFontSize}
                onTypedChange={checks.watch("fontSize")}
                min={6}
                max={36}
                isDisabled={isLocked}
              />
            </>
          }
        >
          <div className="grid gap-2">
            <Segmented
              label={t("text-to-pdf.format")}
              value={format}
              onChange={setChosenFormat}
              isDisabled={isLocked}
              options={FORMATS.map((id) => ({ id, label: t(`text-to-pdf.format.${id}`) }))}
            />
            <p role="status" className="text-sm text-text-2">
              {t(`text-to-pdf.help.${format}`)}
            </p>
          </div>
          <OutputNameField name={name} isDisabled={isLocked} />
        </SettingsForm>
      )}
    </ToolPage>
  );
}
