import { useEffect, useRef, useState } from "react";

import { jobRunner } from "../../platform/instance";
import type { Execution } from "../../platform/runner";
import { useJob } from "../../platform/useJob";
import { useSavedFiles } from "./useSavedFiles";
import { useUnsavedWork } from "./useUnsavedWork";
import { zipOperation } from "./zip";

export interface ToolJobOptions {
  /** Everything the result depends on. A change makes a finished result outdated. */
  changes: readonly unknown[];
  /** The user did work that would have to be done again, such as reordering pages. */
  hasEdits?: boolean;
  /** The tool can return several files. Keeps "download all" working offline. */
  canReturnSeveral?: boolean;
}

/** `useJob` for a tool screen: also tracks what the user would lose by leaving. */
export function useToolJob<I>(
  execution: Execution<I>,
  { changes, hasEdits = false, canReturnSeveral = false }: ToolJobOptions,
) {
  const job = useJob(execution);
  const { status, reset } = job;
  const [wasCancelled, setWasCancelled] = useState(false);
  const { isSaved, markSaved, forgetSaved } = useSavedFiles(job.files);

  const seen = useRef(changes);
  useEffect(() => {
    const isSame = changes.every((value, index) => Object.is(value, seen.current[index]));
    seen.current = changes;
    if (isSame) return;
    forgetSaved();
    setWasCancelled(false);
    if (status === "done" || status === "error") reset();
  }, [changes, status, reset, forgetSaved]);

  const isUnsaved = status === "processing" || ((hasEdits || status === "done") && !isSaved);
  useUnsavedWork(isUnsaved);

  useEffect(() => (canReturnSeveral ? jobRunner.prepare(zipOperation) : undefined), [canReturnSeveral]);

  return {
    ...job,
    run(input: I) {
      setWasCancelled(false);
      job.run(input);
    },
    cancel() {
      job.cancel();
      setWasCancelled(true);
    },
    isProcessing: status === "processing",
    wasCancelled,
    isUnsaved,
    markSaved,
  };
}

/** What the action area needs from a tool's job. */
export type ToolJob = Omit<ReturnType<typeof useToolJob>, "run">;
