import { useEffect, useState } from "react";

import { toJobErrorInfo, type JobErrorInfo } from "../../platform/errors";
import { jobRunner } from "../../platform/instance";
import type { InputFile, JobOutput } from "../../platform/job";
import type { OperationRef } from "../../platform/operation";
import { toInputFile } from "./inputFile";

interface Reading<T> {
  file: File;
  data: T | null;
  error: JobErrorInfo | null;
}

/**
 * Runs an operation that reads a document as soon as it is open. `operation` and `parse` must
 * not change between renders.
 */
export function useFileReading<T>(
  operation: OperationRef<{ readonly file: InputFile }>,
  file: File | null,
  parse: (output: JobOutput) => T | Promise<T>,
) {
  const [reading, setReading] = useState<Reading<T> | null>(null);

  // Loaded ahead, so the tool still works offline.
  useEffect(() => jobRunner.prepare(operation), [operation]);

  useEffect(() => {
    if (!file) return;
    let isCurrent = true;
    const job = jobRunner.start({ kind: "local", local: operation }, { file: toInputFile({ file }) });
    job.result.then(parse).then(
      (data) => {
        if (isCurrent) setReading({ file, data, error: null });
      },
      (error: unknown) => {
        if (isCurrent) setReading({ file, data: null, error: toJobErrorInfo(error) });
      },
    );
    return () => {
      isCurrent = false;
      job.cancel();
    };
  }, [file, operation, parse]);

  const current = file && reading?.file === file ? reading : null;
  return { data: current?.data ?? null, error: current?.error ?? null, isReading: file !== null && !current };
}
