import { jobRunner } from "../../platform/instance";
import type { InputFile } from "../../platform/job";
import type { Localized } from "../../platform/messages";
import type { Execution } from "../../platform/runner";
import type { BatchContext, BatchOutput } from "./batch";

/** Runs one job as a part of a longer run. */
export async function runInBatch<I>(
  execution: Execution<I>,
  input: I,
  { signal, progress, permit }: BatchContext,
  step?: Localized,
): Promise<BatchOutput> {
  signal.throwIfAborted();
  const job = jobRunner.start(execution, input, { onProgress: progress, permit });
  signal.addEventListener("abort", job.cancel, { once: true });
  try {
    const { files, title, notes = [], warnings = [] } = await job.result;
    const facts = title ? [title, ...notes] : notes;
    return {
      files,
      notes: facts.map((message) => ({ step, message })),
      warnings: warnings.map((message) => ({ step, message })),
    };
  } finally {
    signal.removeEventListener("abort", job.cancel);
  }
}

/** The question before a run uploads files, or undefined when it uploads none. */
export function permitFor(tool: Localized, files: readonly InputFile[], options: { hasPassword?: boolean; steps?: readonly Localized[] } = {}) {
  if (files.length === 0) return undefined;
  return (signal: AbortSignal) => jobRunner.requestPermit({ tool, files, signal, ...options });
}
