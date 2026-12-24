import type { InputFile } from "../../platform/job";

export function toInputFile({ file }: { file: File }, id: string = crypto.randomUUID()): InputFile {
  return { id, name: file.name, blob: file };
}
