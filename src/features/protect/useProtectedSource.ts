import { useEffect, useState } from "react";

import { JobError } from "../../platform/errors";
import { jobRunner } from "../../platform/instance";
import { coreMessage } from "../../platform/messages";
import { toInputFile } from "../shared/inputFile";
import { useFileAdmission } from "../shared/useFileAdmission";
import { type ProtectionReport, readProtectionOperation } from "./operation";

export interface ProtectedSource {
  readonly file: File;
  readonly protection: ProtectionReport;
}

async function open(file: File, signal: AbortSignal): Promise<ProtectedSource> {
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new JobError("unsupported-file", { message: coreMessage("core.input.not-pdf") });
  }
  if (file.size === 0) throw new JobError("unsupported-file", { message: coreMessage("core.input.empty-pdf-file") });
  const job = jobRunner.start({ kind: "local", local: readProtectionOperation }, { file: toInputFile({ file }) });
  signal.addEventListener("abort", job.cancel, { once: true });
  const { files } = await job.result;
  return { file, protection: JSON.parse(await files[0].blob.text()) as ProtectionReport };
}

/**
 * The one PDF of a tool that also opens files with a password. The previews cannot show those,
 * so this reads how the file is protected instead. `check` may refuse a file.
 */
export function useProtectedSource(check: (source: ProtectedSource) => void = () => {}) {
  const [source, setSource] = useState<ProtectedSource | null>(null);
  // Loaded ahead, so the tool still works offline.
  useEffect(() => jobRunner.prepare(readProtectionOperation), []);
  const admission = useFileAdmission<ProtectedSource>({
    kind: "pdf",
    async parse(file, signal) {
      const opened = await open(file, signal);
      check(opened);
      return opened;
    },
    onAccepted: ([opened]) => setSource(opened),
  });
  return {
    source,
    admission,
    close() {
      admission.reset();
      setSource(null);
    },
  };
}
