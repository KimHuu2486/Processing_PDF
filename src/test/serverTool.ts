import { formatMessage } from "../platform/i18n";
import type { InputFile, JobOutput } from "../platform/job";
import type { Message } from "../platform/messages";
import type { ServerOperation } from "../platform/server";
import type { ServerToolInput } from "../features/shared/serverTool";

export const translate = (message: Message) => formatMessage("vi", message);

const file: InputFile = { id: "1", name: "a.pdf", blob: new Blob(["x"]) };

/** What the user reads after a server job that ended with this report. */
export function readResult(operation: ServerOperation<ServerToolInput>, report: Record<string, unknown>) {
  const result = { blob: new Blob(["result"]), pages: 1, report };
  const output: JobOutput = operation.toOutput(result, { file, outputName: "b.pdf" });
  return {
    file: output.files[0],
    title: output.title && translate(output.title),
    notes: output.notes?.map(translate) ?? [],
    warnings: output.warnings?.map(translate) ?? [],
  };
}
