import { useEffect, useState, useSyncExternalStore } from "react";

import { jobRunner } from "../../platform/instance";
import { createBatch, type BatchPlan } from "./batch";
import { useChanges } from "./useChanges";
import { useUnsavedWork } from "./useUnsavedWork";
import { zipOperation } from "./zip";

export interface BatchOptions {
  /** Everything the results depend on. A change makes finished results outdated. */
  changes: readonly unknown[];
  /** Several files are open. Keeps "download all" working offline. */
  isUsed: boolean;
}

/** A run over several files of a tool or a workflow, one file at a time. */
export function useBatch<T extends { readonly id: string; readonly name: string }>({
  changes,
  isUsed,
}: BatchOptions) {
  const [batch] = useState(createBatch<T>);
  const state = useSyncExternalStore(batch.subscribe, batch.getState);
  const [isSaved, setSaved] = useState(false);
  const [wasCancelled, setWasCancelled] = useState(false);
  const isRunning = state.status === "asking" || state.status === "running";

  useChanges(changes, () => {
    setSaved(false);
    setWasCancelled(false);
    if (!isRunning) batch.reset();
  });
  useEffect(() => () => batch.reset(), [batch]);
  useEffect(() => (isUsed ? jobRunner.prepare(zipOperation) : undefined), [isUsed]);

  const files = state.rows.flatMap((row) => row.files);
  const isUnsaved = files.length > 0 && !isSaved;
  useUnsavedWork(isUnsaved);

  return {
    ...state,
    /** The results of all rows, in the order of the rows. */
    files,
    isRunning,
    isUnsaved,
    wasCancelled,
    markSaved: () => setSaved(true),
    start(plan: BatchPlan<T>) {
      setSaved(false);
      setWasCancelled(false);
      batch.start(plan);
    },
    retry(plan?: BatchPlan<T>) {
      setSaved(false);
      batch.retry(plan);
    },
    cancel() {
      setWasCancelled(true);
      batch.cancel();
    },
    cancelOne: batch.cancelOne,
    reset: batch.reset,
  };
}

/** What the action area needs from a batch. */
export type BatchView = Omit<ReturnType<typeof useBatch>, "start" | "retry"> & { retry: () => void };
