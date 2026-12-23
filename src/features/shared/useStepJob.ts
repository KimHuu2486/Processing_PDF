import { suffixedFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { jobRunner } from "../../platform/instance";
import type { Catalog } from "../../platform/messages";
import type { ToolManifest } from "../../platform/tool";
import { toInputFile } from "./inputFile";
import { permitFor, runInBatch } from "./runStep";
import type { StepFile, ToolStep } from "./step";
import { useBatch } from "./useBatch";
import type { PageSize } from "./usePageSize";
import type { OpenPdf } from "./usePdfFiles";
import { useToolJob } from "./useToolJob";

export interface StepJobOptions<S> {
  tool: Pick<ToolManifest, "title">;
  files: readonly OpenPdf[];
  settings: S;
  /** Name of the result of a single file. Several files get their names from the step. */
  outputName: string;
  /** Size of the first page of a single file, when the screen has read it. */
  firstPage?: PageSize;
  /** A single file can become several. */
  returnsSeveral?: boolean;
  /** Anything else that the result depends on. Always as many entries. */
  changes?: readonly unknown[];
}

/** Runs a step on the open files: a single file as one job, several as a batch. */
export function useStepJob<S, I, C extends Catalog>(
  step: ToolStep<S, I, C>,
  { tool, files, settings, outputName, firstPage, returnsSeveral = false, changes = [] }: StepJobOptions<S>,
) {
  const { locale } = useI18n();
  const isSeveral = files.length > 1;
  const job = useToolJob(step.execution(settings), {
    changes: [files, settings, outputName, ...changes],
    canReturnSeveral: isSeveral || returnsSeveral,
  });
  const batch = useBatch<OpenPdf>({ changes: [files, settings, ...changes], isUsed: isSeveral });

  function inputOf(file: StepFile, chosen: S, name: string) {
    return step.toInput(chosen, file, { outputName: name, isForAnyFile: isSeveral, locale });
  }

  /** `changed` replaces settings that the screen only sets now. */
  function run(changed?: Partial<S>) {
    const chosen = { ...settings, ...changed };
    const execution = step.execution(chosen);
    if (!isSeveral) {
      const [file] = files;
      if (!file) return;
      const input = inputOf({ ...file, firstPage }, chosen, outputName);
      if (input instanceof Promise) void input.then(job.run);
      else job.run(input);
      return;
    }
    const { suffix, extension } = step.output(chosen);
    const nameOf = (file: OpenPdf) => suffixedFileName(file.name, suffix, extension);
    // Only jobs of the server need a question, and their input never has to be read first.
    const uploads = execution.kind === "local" ? [] : files.filter((file) => {
      const input = inputOf(file, chosen, nameOf(file));
      return !(input instanceof Promise) && jobRunner.willUpload(execution, input);
    });
    const ask = permitFor(tool.title, uploads.map((file) => toInputFile(file, file.id)));
    batch.start({
      items: files,
      requestPermit: ask && ((_, signal) => ask(signal)),
      run: async (file, context) =>
        runInBatch(execution, await inputOf(file, chosen, nameOf(file)), context),
    });
  }

  return {
    job,
    batch,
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
