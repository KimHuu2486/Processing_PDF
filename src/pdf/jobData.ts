import type { JobOutput } from "../platform/job";
import type { Message } from "../platform/messages";

const MIME_TYPE = "application/json";

/** Findings of a job for a screen to show, as a file because jobs return files. */
export function dataOutput(name: string, data: unknown, warnings: readonly Message[] = []): JobOutput {
  const blob = new Blob([JSON.stringify(data)], { type: MIME_TYPE });
  return { files: [{ name, mimeType: MIME_TYPE, blob }], warnings };
}

/** Reads the findings back. `T` is the type that the operation documents. */
export async function readDataOutput<T>({ files }: JobOutput): Promise<T> {
  const file = files.find(({ mimeType }) => mimeType === MIME_TYPE);
  if (!file) throw new Error("The job returned no data");
  return JSON.parse(await file.blob.text()) as T;
}
