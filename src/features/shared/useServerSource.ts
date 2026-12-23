import { useState } from "react";

import { JobError } from "../../platform/errors";
import { coreMessage } from "../../platform/messages";
import { readPdfMetadata } from "./pdfMetadata";
import { useFileAdmission } from "./useFileAdmission";

export const SERVER_MAX_MB = 20;

export interface ServerSource {
  readonly file: File;
  /** Unknown for Office files, and for PDF files that do not open here. */
  readonly pageCount?: number;
  readonly needsPassword: boolean;
}

export interface ServerSourceOptions {
  readonly maxPages: number;
  /** Reads the PDF here first, so that a file which cannot work is not uploaded. */
  readonly readsPdf: boolean;
}

export async function openServerSource(
  file: File,
  { maxPages, readsPdf }: ServerSourceOptions,
  signal?: AbortSignal,
): Promise<ServerSource> {
  if (file.size === 0) {
    throw new JobError("unsupported-file", { message: coreMessage("core.input.empty-file") });
  }
  if (file.size > SERVER_MAX_MB * 1024 * 1024) {
    throw new JobError("too-large", {
      message: coreMessage("core.server.file-too-large-of", { max: SERVER_MAX_MB }),
    });
  }
  if (!readsPdf) return { file, needsPassword: false };
  let pageCount: number;
  try {
    ({ pageCount } = await readPdfMetadata(file, signal));
  } catch (error) {
    if (error instanceof JobError && error.code === "encrypted-pdf") return { file, needsPassword: true };
    throw error;
  }
  if (pageCount > maxPages) {
    throw new JobError("too-large", {
      message: coreMessage("core.server.too-many-pages-of", { pages: pageCount, max: maxPages }),
    });
  }
  return { file, pageCount, needsPassword: false };
}

/** The one file of a tool that runs on the server. Files with a password are welcome. */
export function useServerSource(options: ServerSourceOptions) {
  const [source, setSource] = useState<ServerSource | null>(null);
  const admission = useFileAdmission<ServerSource>({
    kind: "other",
    parse: (file, signal) => openServerSource(file, options, signal),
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
