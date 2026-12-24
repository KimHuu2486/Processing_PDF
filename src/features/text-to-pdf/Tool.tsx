import { useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { Segmented } from "../../ui/primitives/Segmented";
import { TextArea } from "../../ui/primitives/TextArea";
import { OutputNameField } from "../shared/OutputNameField";
import { routeOptionOrNone } from "../shared/routeParam";
import { StepAction } from "../shared/StepAction";
import { StepFiles } from "../shared/StepFiles";
import { ToolPage } from "../shared/ToolPage";
import { useFieldChecks } from "../shared/useFieldChecks";
import { useOpenFiles } from "../shared/useOpenFiles";
import { useOutputName } from "../shared/useOutputName";
import { usePreparedOperations } from "../shared/usePreparedOperations";
import { useStepJob } from "../shared/useStepJob";
import type { TextToPdfMessages } from "./operation";
import step, { executions, FORMATS, TextToPdfForm, type TextToPdfSettings } from "./step";
import tool from "./tool";

export default function TextToPdfTool() {
  const { t, locale } = useI18n<TextToPdfMessages>();
  const [from, setFrom] = useState<"file" | "typed">("file");
  const [typed, setTyped] = useState("");
  const [settings, setSettings] = useState<TextToPdfSettings>(() => ({
    ...step.initial(t, locale),
    format: routeOptionOrNone("format", FORMATS) ?? "auto",
  }));
  const change = (next: Partial<TextToPdfSettings>) => setSettings((current) => ({ ...current, ...next }));
  const checks = useFieldChecks();
  const files = useOpenFiles({ kind: "other", parse: async (file: File) => ({ file }) });
  const { source, isSeveral } = files;

  const isTyping = from === "typed";
  const typedName = `${t("text-to-pdf.typed-name")}.txt`;
  const typedFiles = useMemo(
    () => [{ id: "typed", name: typedName, file: new File([typed], typedName, { type: "text/plain" }) }],
    [typed, typedName],
  );
  const hasSource = isTyping || source !== null;
  const fileName = isTyping ? typedName : (source?.name ?? "");
  const name = useOutputName(suffixedFileName(fileName, ""));
  usePreparedOperations(executions);
  const work = useStepJob(step, {
    tool,
    files: isTyping ? typedFiles : files.items,
    settings,
    outputName: name.fileName,
    hasEdits: isTyping && typed !== "",
  });

  function startOver() {
    files.close();
    setTyped("");
    change({ format: "auto" });
    checks.reset();
    name.reset();
    work.reset();
  }

  function missing() {
    if (isTyping && !typed.trim()) return t("text-to-pdf.type-first");
    return checks.hasProblem ? t("text-to-pdf.font-size-check") : undefined;
  }

  return (
    <ToolPage
      tool={tool}
      isEmpty={!hasSource}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t("text-to-pdf.submit")}
          missing={missing()}
          onRun={() => work.run()}
          doneTitle={t("text-to-pdf.done")}
          onStartOver={startOver}
        />
      }
    >
      {!source && (
        <Segmented
          label={t("text-to-pdf.from")}
          value={from}
          onChange={setFrom}
          isDisabled={work.isLocked}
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
          isDisabled={work.isLocked}
          rows={10}
        />
      ) : (
        <StepFiles tool={tool} files={files} work={work} onStartOver={startOver} types={t("text-to-pdf.types")} />
      )}
      {hasSource && (
        <TextToPdfForm
          settings={settings}
          onChange={change}
          pageCount={undefined}
          checks={checks}
          isDisabled={work.isLocked}
          fileName={isSeveral ? undefined : fileName}
          preview={!isSeveral && <OutputNameField name={name} isDisabled={work.isLocked} />}
        />
      )}
    </ToolPage>
  );
}
