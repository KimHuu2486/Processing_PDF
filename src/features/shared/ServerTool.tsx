import { useEffect, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { serverTransport } from "../../platform/instance";
import type { Catalog } from "../../platform/messages";
import type { ToolManifest } from "../../platform/tool";
import { TextField } from "../../ui/primitives/TextField";
import { toInputFile } from "./inputFile";
import { OutputNameField } from "./OutputNameField";
import type { ServerSettings, ServerStep } from "./serverStep";
import { SERVER_MAX_MB, type ServerSource } from "./serverSource";
import { StepAction } from "./StepAction";
import { StepFiles } from "./StepFiles";
import { ToolPage } from "./ToolPage";
import { useFieldChecks } from "./useFieldChecks";
import { useOpenFiles } from "./useOpenFiles";
import { useOutputName } from "./useOutputName";
import { useStepJob } from "./useStepJob";

export interface ServerToolProps<C extends Catalog> {
  tool: ToolManifest;
  step: ServerStep<C>;
}

const TYPES = {
  pdf: "core.input.pdf-limits",
  "damaged-pdf": "core.input.pdf-limits",
  docx: "core.input.docx-files",
  xlsx: "core.input.xlsx-files",
  pptx: "core.input.pptx-files",
} as const;

const START: ServerSettings = { isOptionOn: false };

/** Screen of a tool that sends files to the server and gets one back for each. */
export function ServerTool<C extends Catalog>({ tool, step }: ServerToolProps<C>) {
  const { t } = useI18n<Catalog>();
  const files = useOpenFiles<ServerSource>({
    kind: "other",
    parse: (file, signal) => step.open!(file, signal),
  });
  const { items, source, isSeveral } = files;
  const [settings, setSettings] = useState(START);
  const [passwords, setPasswords] = useState<Readonly<Record<string, string>>>({});
  const checks = useFieldChecks();
  const { suffix, extension } = step.output(settings);
  const name = useOutputName(suffixedFileName(source?.name ?? "", suffix, extension), extension);
  const work = useStepJob(step, { tool, files: items, settings, outputName: name.fileName, passwords });
  const { job, batch } = work;

  // Some files turn out to have a password only on the server.
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const isAboutPassword = (problem?: string) => problem === "encrypted-pdf" || problem === "wrong-password";
  const refused = isSeveral
    ? batch.rows.filter(({ error }) => isAboutPassword(error?.server)).map(({ id }) => id)
    : source && isAboutPassword(job.error?.server)
      ? [source.id]
      : [];
  if (refused.some((id) => !asked.has(id))) setAsked(new Set([...asked, ...refused]));
  const locked = items.filter(({ id, needsPassword }) => needsPassword || asked.has(id));

  // Picking a file shows that the tool will be used, so the server may start now.
  const hasFiles = items.length > 0;
  useEffect(() => (hasFiles ? serverTransport.prewarm() : undefined), [hasFiles]);

  function startOver() {
    files.close();
    setPasswords({});
    setSettings(START);
    name.reset();
    work.reset();
  }

  const { remedy } = step;
  return (
    <ToolPage
      tool={tool}
      isEmpty={!source}
      action={
        <StepAction
          tool={tool}
          work={work}
          label={t(step.submit)}
          missing={locked.some(({ id }) => !passwords[id]) ? t("core.error.password-needed") : undefined}
          onRun={() => work.run()}
          doneTitle={t(step.done)}
          note={t("core.server.deleted")}
          remedy={
            source && remedy && job.error?.server === remedy.problem
              ? {
                  label: t(remedy.label),
                  onAction: () =>
                    job.run({
                      file: toInputFile(source),
                      password: passwords[source.id] || undefined,
                      options: remedy.options,
                      outputName: name.fileName,
                    }),
                }
              : undefined
          }
          onStartOver={startOver}
        />
      }
    >
      <StepFiles
        tool={tool}
        files={files}
        work={work}
        onStartOver={startOver}
        types={t("core.input.server-limits", {
          types: t(TYPES[step.input]),
          size: SERVER_MAX_MB,
          pages: step.maxPages,
        })}
      />
      {source && (
        <>
          {isSeveral && <p className="text-sm text-text-2">{t("core.batch.server")}</p>}
          {locked.map(({ id, name: fileName }) => (
            <TextField
              key={id}
              label={isSeveral ? t("core.batch.password", { name: fileName }) : t("core.tool.file-password")}
              type="password"
              value={passwords[id] ?? ""}
              onChange={(password) => setPasswords((current) => ({ ...current, [id]: password }))}
              isDisabled={work.isLocked}
            />
          ))}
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
