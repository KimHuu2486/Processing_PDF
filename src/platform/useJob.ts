import { useCallback, useEffect, useRef, useState } from "react";

import { toJobErrorInfo, type JobErrorInfo } from "./errors";
import { jobRunner } from "./instance";
import type { Progress } from "./job";
import type { Message } from "./messages";
import type { Execution, JobHandle } from "./runner";

export interface ResultFile {
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly blob: Blob;
  /** Object URL owned by the job; revoked on rerun, reset and unmount. */
  readonly url: string;
}

interface JobState {
  readonly status: "idle" | "processing" | "done" | "error";
  readonly progress: Progress | null;
  readonly error: JobErrorInfo | null;
  readonly files: readonly ResultFile[];
  /** Replaces the tool's own heading of the result. */
  readonly title: Message | null;
  readonly notes: readonly Message[];
  readonly warnings: readonly Message[];
}

const IDLE: JobState = {
  status: "idle",
  progress: null,
  error: null,
  files: [],
  title: null,
  notes: [],
  warnings: [],
};

/** Runs one tool's jobs, one at a time. `execution` must be a stable object. */
export function useJob<I>(execution: Execution<I>) {
  const [state, setState] = useState<JobState>(IDLE);
  const active = useRef<{ job?: JobHandle } | null>(null);
  const urls = useRef<string[]>([]);

  /** Forgets the current job, so nothing it does later is observed. */
  const clear = useCallback(() => {
    const previous = active.current;
    active.current = null;
    previous?.job?.cancel();
    urls.current.forEach((url) => URL.revokeObjectURL(url));
    urls.current = [];
  }, []);

  const reset = useCallback(() => {
    clear();
    setState(IDLE);
  }, [clear]);

  const run = useCallback(
    (input: I) => {
      if (active.current) return;
      clear();
      setState({ ...IDLE, status: "processing" });
      // Progress can arrive before start() returns, so the slot exists first.
      const current: { job?: JobHandle } = {};
      active.current = current;
      const job = jobRunner.start(execution, input, {
        onProgress: (progress) => {
          if (active.current === current) setState((shown) => ({ ...shown, progress }));
        },
      });
      current.job = job;
      job.result.then(
        (output) => {
          if (active.current !== current) return;
          active.current = null;
          const files = output.files.map(({ name, mimeType, blob }) => ({
            name,
            mimeType,
            size: blob.size,
            blob,
            url: URL.createObjectURL(blob),
          }));
          urls.current = files.map((file) => file.url);
          setState({
            ...IDLE,
            status: "done",
            files,
            title: output.title ?? null,
            notes: output.notes ?? [],
            warnings: output.warnings ?? [],
          });
        },
        (reason: unknown) => {
          if (active.current !== current) return;
          active.current = null;
          const error = toJobErrorInfo(reason);
          if (error.code === "cancelled") {
            setState(IDLE);
            return;
          }
          console.error(`Job failed: ${error.code}`, error.diagnostic ?? "");
          setState({ ...IDLE, status: "error", error });
        },
      );
    },
    [clear, execution],
  );

  useEffect(() => {
    const release = execution.kind === "server" ? undefined : jobRunner.prepare(execution.local);
    return () => {
      clear();
      release?.();
    };
  }, [clear, execution]);

  const dismissError = useCallback(() => setState((current) => ({ ...current, error: null })), []);

  return { ...state, run, reset, cancel: reset, dismissError };
}

/** The part of a job that shared components show. */
export type JobView = Omit<ReturnType<typeof useJob>, "run">;
