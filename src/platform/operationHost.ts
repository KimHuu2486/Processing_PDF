import { toJobErrorInfo, type JobErrorInfo } from "./errors";
import type { JobOutput, Progress } from "./job";
import type { LocalOperation } from "./operation";

export type WorkerRequest =
  | { type: "prepare"; operation: string }
  | { type: "run"; operation: string; input: unknown };

export type WorkerEvent =
  | { type: "progress"; progress: Progress }
  | { type: "result"; output: JobOutput }
  | { type: "error"; error: JobErrorInfo };

const PROGRESS_INTERVAL_MS = 80;

interface OperationHostOptions {
  load(id: string): Promise<LocalOperation<unknown>>;
  post(event: WorkerEvent): void;
  now(): number;
}

/** Worker side of a job, separate from the worker globals so it can be tested. */
export function createOperationHost({ load, post, now }: OperationHostOptions) {
  // A worker is cancelled by terminating it, so this signal never fires.
  const { signal } = new AbortController();

  return async (request: WorkerRequest): Promise<void> => {
    try {
      const operation = await load(request.operation);
      if (request.type === "prepare") return;
      operation.ref.validate(request.input);
      let lastPhase: Progress["phase"] | undefined;
      let lastPost = 0;
      const output = await operation.run(request.input, {
        signal,
        progress(progress) {
          const time = now();
          if (progress.phase === lastPhase && time - lastPost < PROGRESS_INTERVAL_MS) return;
          lastPhase = progress.phase;
          lastPost = time;
          post({ type: "progress", progress });
        },
      });
      post({ type: "result", output });
    } catch (error) {
      post({ type: "error", error: toJobErrorInfo(error) });
    }
  };
}
