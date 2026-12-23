import { useEffect, useMemo, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { serverTransport } from "../../platform/instance";
import type { Execution } from "../../platform/runner";
import type { ServerOperation } from "../../platform/server";
import type { ServerProblem } from "../../platform/serverErrors";
import type { ToolManifest } from "../../platform/tool";
import { Checkbox } from "../../ui/primitives/Checkbox";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "./inputFile";
import { JobAction } from "./JobAction";
import { OutputNameField } from "./OutputNameField";
import { PlainFile } from "./PlainFile";
import type { ServerToolInput } from "./serverTool";
import { SourceFile } from "./SourceFile";
import { ToolFiles } from "./ToolFiles";
import { ToolPage } from "./ToolPage";
import { useOutputName } from "./useOutputName";
import { SERVER_MAX_MB, useServerSource, type ServerSource } from "./useServerSource";
import { useToolJob } from "./useToolJob";

export interface ServerToolProps {
  tool: ToolManifest;
  operation: ServerOperation<ServerToolInput>;
  /** The file that the tool opens. */
  input: "pdf" | "damaged-pdf" | "docx" | "xlsx" | "pptx";
  maxPages: number;
  output: { suffix: string; extension: string };
  submit: string;
  done: string;
  /** What the result will lack or change. Shown before the upload. */
  limits: readonly string[];
  /** A setting of the tool, off by default. */
  option?: { name: string; label: string; help: string };
  /** Other options that can help after one problem. */
  remedy?: { problem: ServerProblem; label: string; options: Readonly<Record<string, unknown>> };
}

const TYPES = {
  pdf: "core.input.pdf-limits",
  "damaged-pdf": "core.input.pdf-limits",
  docx: "core.input.docx-files",
  xlsx: "core.input.xlsx-files",
  pptx: "core.input.pptx-files",
} as const;

/** Screen of a tool that sends one file to the server and gets one back. */
export function ServerTool({
  tool,
  operation,
  input,
  maxPages,
  output,
  submit,
  done,
  limits,
  option,
  remedy,
}: ServerToolProps) {
  const { t } = useI18n();
  const { source, admission, close } = useServerSource({ maxPages, readsPdf: input === "pdf" });
  const [password, setPassword] = useState("");
  const [isOptionOn, setOptionOn] = useState(false);
  const name = useOutputName(
    suffixedFileName(source?.file.name ?? "", output.suffix, output.extension),
    output.extension,
  );
  const execution = useMemo<Execution<ServerToolInput>>(
    () => ({ kind: "server", server: operation }),
    [operation],
  );
  const job = useToolJob(execution, { changes: [source, password, isOptionOn, name.fileName] });

  // Some files turn out to have a password only on the server.
  const [asked, setAsked] = useState<ServerSource | null>(null);
  const problem = job.error?.server;
  const isAboutPassword = problem === "encrypted-pdf" || problem === "wrong-password";
  if (isAboutPassword && asked !== source) setAsked(source);
  const needsPassword = source !== null && (source.needsPassword || asked === source);

  // Picking a file shows that the tool will be used, so the server may start now.
  useEffect(() => (source ? serverTransport.prewarm() : undefined), [source]);

  function run(options?: Readonly<Record<string, unknown>>) {
    if (!source) return;
    job.run({
      file: toInputFile(source),
      password: needsPassword ? password : undefined,
      options: options ?? (option && isOptionOn ? { [option.name]: true } : undefined),
      outputName: name.fileName,
    });
  }

  function startOver() {
    close();
    setPassword("");
    setOptionOn(false);
    name.reset();
    job.reset();
  }

  const isDisabled = job.isProcessing;
  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <JobAction
          tool={tool}
          job={job}
          label={submit}
          missing={needsPassword && !password ? t("core.error.password-needed") : undefined}
          onRun={() => run()}
          doneTitle={done}
          note={t("core.server.deleted")}
          remedy={
            remedy && problem === remedy.problem
              ? { label: remedy.label, onAction: () => run(remedy.options) }
              : undefined
          }
          onStartOver={startOver}
        />
      }
    >
      <div className="grid min-w-0 gap-2">
        {source &&
          (source.pageCount === undefined ? (
            <PlainFile file={source.file} onRemove={startOver} isDisabled={isDisabled} />
          ) : (
            <SourceFile
              source={{ file: source.file, pageCount: source.pageCount }}
              onRemove={startOver}
              isDisabled={isDisabled}
            />
          ))}
        <ToolFiles
          tool={tool}
          admission={admission}
          onFiles={admission.addFiles}
          hasFiles={source !== null}
          types={t("core.input.server-limits", {
            types: t(TYPES[input]),
            size: SERVER_MAX_MB,
            pages: maxPages,
          })}
        />
      </div>
      {source && (
        <>
          {needsPassword && (
            <TextField
              label={t("core.tool.file-password")}
              type="password"
              value={password}
              onChange={setPassword}
              isDisabled={isDisabled}
            />
          )}
          {option && (
            <Checkbox
              label={option.label}
              help={option.help}
              isSelected={isOptionOn}
              onChange={setOptionOn}
              isDisabled={isDisabled}
            />
          )}
          <OutputNameField name={name} isDisabled={isDisabled} />
          <section className="grid gap-2">
            <h2 className="font-semibold">{t("core.tool.good-to-know")}</h2>
            <ul className="grid list-disc gap-1 pl-5 text-text-2">
              {limits.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </ToolPage>
  );
}
