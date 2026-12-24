import { useEffect, useRef, useState } from "react";

import { jobRunner } from "../../platform/instance";
import type { Execution } from "../../platform/runner";
import { useJob, type ResultFile } from "../../platform/useJob";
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
  /** Which files the user can download, if some are only data for the screen. */
  isDownload?: (file: ResultFile) => boolean;
}

/** `useJob` for a tool screen: also tracks what the user would lose by leaving. */
export function useToolJob<I>(
  execution: Execution<I>,
  { changes, hasEdits = false, canReturnSeveral = false, isDownload = () => true }: ToolJobOptions,
) {
  const job = useJob(execution);
  const { status, reset } = job;
  const [wasCancelled, setWasCancelled] = useState(false);
  const downloads = job.files.filter(isDownload);
  const { isSaved, markSaved, forgetSaved } = useSavedFiles(downloads);

  const seen = useRef(changes);
  useEffect(() => {
    const isSame = changes.every((value, index) => Object.is(value, seen.current[index]));
    seen.current = changes;
    if (isSame) return;
    forgetSaved();
    setWasCancelled(false);
    if (status === "done" || status === "error") reset();
  }, [changes, status, reset, forgetSaved]);

  const isUnsaved = status === "processing" || ((hasEdits || downloads.length > 0) && !isSaved);
  useUnsavedWork(isUnsaved);

  useEffect(() => (canReturnSeveral ? jobRunner.prepare(zipOperation) : undefined), [canReturnSeveral]);

  return {
    ...job,
    downloads,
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
