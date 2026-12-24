import { useEffect } from "react";

import { JobError } from "../../platform/errors";
import { jobRunner } from "../../platform/instance";
import { coreMessage } from "../../platform/messages";
import { toInputFile } from "../shared/inputFile";
import { useOpenFiles } from "../shared/useOpenFiles";
import { type ProtectionReport, readProtectionOperation } from "./operation";

export interface ProtectedSource {
  readonly file: File;
  readonly protection: ProtectionReport;
}

export async function openProtected(file: File, signal?: AbortSignal): Promise<ProtectedSource> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new JobError("unsupported-file", { message: coreMessage("core.input.not-pdf") });
  }
  if (file.size === 0) throw new JobError("unsupported-file", { message: coreMessage("core.input.empty-pdf-file") });
  const job = jobRunner.start({ kind: "local", local: readProtectionOperation }, { file: toInputFile({ file }) });
  signal?.addEventListener("abort", job.cancel, { once: true });
  const { files } = await job.result;
  return { file, protection: JSON.parse(await files[0].blob.text()) as ProtectionReport };
}

/**
 * Files of a tool that also opens those with a password. The previews cannot show them, so this
 * reads how each file is protected instead. `parse` may refuse a file.
 */
export function useProtectedFiles(parse: (file: File, signal: AbortSignal) => Promise<ProtectedSource> = openProtected) {
  // Loaded ahead, so the tool still works offline.
  useEffect(() => jobRunner.prepare(readProtectionOperation), []);
  return useOpenFiles<ProtectedSource>({ kind: "pdf", parse });
}

/** The file has to be opened with a password before its protection can change. */
export const needsPassword = ({ protection }: ProtectedSource): boolean =>
  protection.isProtected && !protection.canChange;
