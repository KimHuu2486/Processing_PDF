import { useCallback, useEffect, useRef } from "react";

import { readDataOutput } from "../../pdf/jobData";
import { jobRunner } from "../../platform/instance";
import type { InputFile, JobOutput } from "../../platform/job";
import type { Message } from "../../platform/messages";
import type { OperationRef } from "../../platform/operation";
import type { JobHandle } from "../../platform/runner";
import type { FormDataFormat } from "../../pdf/formData";
import {
  exportFormOperation, fillFormOperation, type FormReport, importFormOperation, readFormOperation, resetFormOperation,
} from "./operation";
import { type Values, valuesFrom } from "./values";

const OUTPUT_NAME = "form.pdf";
/** These describe the file that an import would save. Here the values only go to the screen. */
const SHOWN_WARNINGS = ["fill-form.warning.unknown-fields", "fill-form.warning.skipped"];

export interface TaskResult {
  readonly values: Values;
  readonly warnings: readonly Message[];
}

/** Reset, import and export. They give values to the screen or a data file, and never save the form. */
export function useFormTasks() {
  const running = useRef(new Set<JobHandle>());

  // Loaded ahead, so that they still work after the connection is lost.
  useEffect(() => {
    const releases = [resetFormOperation, importFormOperation, exportFormOperation].map((operation) => jobRunner.prepare(operation));
    return () => releases.forEach((release) => release());
  }, []);
  useEffect(() => {
    const jobs = running.current;
    return () => jobs.forEach((job) => job.cancel());
  }, []);

  const start = useCallback(async <I,>(operation: OperationRef<I>, input: I): Promise<JobOutput> => {
    const job = jobRunner.start({ kind: "local", local: operation }, input);
    running.current.add(job);
    try {
      return await job.result;
    } finally {
      running.current.delete(job);
    }
  }, []);

  /** The values in a file that another operation wrote. */
  const read = async (file: InputFile, { files: [{ blob }], warnings = [] }: JobOutput): Promise<TaskResult> => {
    const report = await readDataOutput<FormReport>(await start(readFormOperation, { file: { ...file, blob } }));
    return { values: valuesFrom(report.fields), warnings: warnings.filter(({ key }) => SHOWN_WARNINGS.includes(key)) };
  };

  return {
    reset: async (file: InputFile) => read(file, await start(resetFormOperation, { file, outputName: OUTPUT_NAME })),
    import: async (file: InputFile, data: InputFile) =>
      read(file, await start(importFormOperation, { file, data, outputName: OUTPUT_NAME })),
    /** `changes` are filled in first. */
    async export(file: InputFile, changes: Values, format: FormDataFormat): Promise<JobOutput> {
      const hasChanges = Object.keys(changes).length > 0;
      const filled = hasChanges ? await start(fillFormOperation, { file, values: changes, outputName: OUTPUT_NAME }) : null;
      return start(exportFormOperation, { file: filled ? { ...file, blob: filled.files[0].blob } : file, format });
    },
  };
}
