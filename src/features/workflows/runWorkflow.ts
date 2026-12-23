import { suffixedFileName } from "../../pdf/naming";
import type { OutputFile, Progress } from "../../platform/job";
import { type Locale, messagesOf } from "../../platform/messages";
import { type BatchContext, type BatchOutput, type Remark, StepError } from "../shared/batch";
import { selectPdf } from "../shared/pdfInput";
import { runInBatch } from "../shared/runStep";
import type { StepFile } from "../shared/step";
import { type AnyStep } from "../shared/steps";
import { stepOf, toolOf, type WorkflowStep } from "./workflow";

export type WorkflowMessages = typeof import("./messages.vi").default;
const message = messagesOf<WorkflowMessages>();

export interface WorkflowSource {
  readonly file: File;
  readonly password?: string;
}

/** Checks a file for a step exactly as the tool of the step does. */
export async function openFor(step: AnyStep, file: File, signal?: AbortSignal) {
  return step.open ? step.open(file, signal) : { ...(await selectPdf(file, signal)), needsPassword: false };
}

/** Keeps what the server says about waiting; otherwise the number of the step says more. */
function stepProgress(progress: Progress, index: number, total: number): Progress {
  const isWaiting = progress.message?.key === "core.job.server-turn";
  return {
    phase: "processing",
    fraction: (index + (progress.phase === "uploading" ? 0 : (progress.fraction ?? 0))) / total,
    message: isWaiting ? progress.message : message("workflows.progress", { step: index + 1, total }),
  };
}

/**
 * Takes files through all steps. A step that makes several files hands all of them on, and a step
 * that joins files gets all of them at once.
 */
export async function runWorkflow(
  steps: readonly WorkflowStep[],
  sources: readonly WorkflowSource[],
  locale: Locale,
  context: BatchContext,
  /** New passwords by the id of the step, for this run only. */
  secrets: Readonly<Record<string, string>> = {},
): Promise<BatchOutput> {
  const { signal, permit } = context;
  const notes: Remark[] = [];
  const warnings: Remark[] = [];
  let current: readonly WorkflowSource[] = sources;
  let results: readonly OutputFile[] = [];

  for (const [index, { id, tool, settings }] of steps.entries()) {
    const step = stepOf(tool);
    const { title } = toolOf(tool);
    const isLast = index === steps.length - 1;
    const { extension } = step.output(settings);
    const nameFor = (file: File) => suffixedFileName(file.name, isLast ? "_processed" : "", extension);

    const run = async (sent: readonly WorkflowSource[], share: number, shares: number) => {
      const files: StepFile[] = [];
      for (const { file, password } of sent) {
        const { pageCount = 0, needsPassword } = await openFor(step, file, signal);
        // A file that does not open here may still need its password.
        files.push({ file, pageCount, password: needsPassword || pageCount === 0 ? password : undefined });
      }
      const words = { outputName: nameFor(files[0].file), isForAnyFile: true, locale, secret: secrets[id] };
      const input = await (step.combine ? step.combine(settings, files, words) : step.toInput(settings, files[0], words));
      const output = await runInBatch(
        step.execution(settings, files[0].file),
        input,
        {
          ...context,
          progress: (progress) =>
            context.progress(
              stepProgress(
                { ...progress, fraction: (share + (progress.fraction ?? 0)) / shares },
                index,
                steps.length,
              ),
            ),
        },
        title,
      );
      notes.push(...(output.notes ?? []));
      warnings.push(...(output.warnings ?? []));
      return output.files.map((made) => ({ made, source: sent[0] }));
    };

    try {
      const made: { made: OutputFile; source: WorkflowSource }[] = [];
      if (step.combine) made.push(...(await run(current, 0, 1)));
      else for (const [share, source] of current.entries()) made.push(...(await run([source], share, current.length)));
      results = made.map((entry) => entry.made);
      current = made.map(({ made: { name, blob, mimeType }, source }) => {
        const file = new File([blob], name, { type: mimeType });
        permit?.extend(source.file, file);
        return { file, password: source.password };
      });
    } catch (reason) {
      signal.throwIfAborted();
      throw new StepError(title, reason);
    }
  }
  return { files: results, notes, warnings };
}
