import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import type { Catalog } from "../../platform/messages";
import type { ToolManifest } from "../../platform/tool";
import type { BatchPlan } from "./batch";
import { toInputFile } from "./inputFile";
import { permitFor, runInBatch } from "./runStep";
import type { StepFile, ToolStep } from "./step";
import { useBatch } from "./useBatch";
import type { OpenFile } from "./useOpenFiles";
import type { PageSize } from "./usePageSize";
import { useToolJob } from "./useToolJob";

const NO_PASSWORDS: Readonly<Record<string, string>> = {};

export interface StepJobOptions<S> {
  tool: Pick<ToolManifest, "title">;
  files: readonly OpenFile[];
  settings: S;
  /** Name of the result of a single file. Several files get their names from the step. */
  outputName: string;
  /** Size of the first page of a single file, when the screen has read it. */
  firstPage?: PageSize;
  /** A single file can become several. */
  returnsSeveral?: boolean;
  /** The user did work that would have to be done again. */
  hasEdits?: boolean;
  /** By the id of the file. */
  passwords?: Readonly<Record<string, string>>;
  /** Anything else that the result depends on. Always as many entries. */
  changes?: readonly unknown[];
}

/** Runs a step on the open files: a single file as one job, several as a batch. */
export function useStepJob<S, I, C extends Catalog>(
  step: Pick<ToolStep<S, I, C>, "execution" | "toInput" | "output" | "needsServer">,
  {
    tool,
    files,
    settings,
    outputName,
    firstPage,
    returnsSeveral = false,
    hasEdits,
    passwords = NO_PASSWORDS,
    changes = [],
  }: StepJobOptions<S>,
) {
  const { locale } = useI18n();
  const isSeveral = files.length > 1;
  const job = useToolJob(step.execution(settings, files[0]?.file), {
    hasEdits,
    changes: [files, settings, outputName, passwords, ...changes],
    canReturnSeveral: isSeveral || returnsSeveral,
  });
  // A password that was missing must not discard the files that are finished.
  const batch = useBatch<OpenFile>({ changes: [files, settings, ...changes], isUsed: isSeveral });

  function inputOf(file: OpenFile & Pick<StepFile, "firstPage">, chosen: S, name: string) {
    return step.toInput(
      chosen,
      { ...file, pageCount: file.pageCount ?? 0, password: passwords[file.id] || undefined },
      { outputName: name, isForAnyFile: isSeveral, locale },
    );
  }

  function planOf(chosen: S): BatchPlan<OpenFile> {
    const { suffix, extension } = step.output(chosen);
    const nameOf = (file: OpenFile) => suffixedFileName(file.name, suffix, extension);
    const isUploading = step.needsServer?.(chosen) ?? false;
    return {
      items: files,
      requestPermit: isUploading
        ? (items, signal) =>
            permitFor(
              tool.title,
              items.map(({ file }) => toInputFile({ file })),
              { hasPassword: items.some(({ id }) => Boolean(passwords[id])) },
            )(signal)
        : undefined,
      run: async (file, context) =>
        runInBatch(step.execution(chosen, file.file), await inputOf(file, chosen, nameOf(file)), context),
    };
  }

  /** `changed` replaces settings that the screen only sets now. */
  function run(changed?: Partial<S>) {
    const chosen = { ...settings, ...changed };
    if (isSeveral) {
      batch.start(planOf(chosen));
      return;
    }
    const [file] = files;
    if (!file) return;
    const input = inputOf({ ...file, firstPage }, chosen, outputName);
    if (input instanceof Promise) void input.then(job.run);
    else job.run(input);
  }

  return {
    job,
    batch: { ...batch, retry: () => batch.retry(planOf(settings)) },
    isSeveral,
    isLocked: job.isProcessing || batch.isRunning,
    run,
    reset() {
      job.reset();
      batch.reset();
    },
  };
}

export type StepJob = Omit<ReturnType<typeof useStepJob>, "run">;
