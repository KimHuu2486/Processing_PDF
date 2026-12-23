/** Runs operations through the real runner and worker, for e2e/operations. */
import type { OperationPage, PageFile } from "../../e2e/operations/protocol";
import { svgToPng } from "../features/images-to-pdf/svgImage";
import { JobError } from "../platform/errors";
import { jobRunner } from "../platform/instance";
import type { InputFile, OutputFile } from "../platform/job";

const toBlob = ({ base64 }: PageFile) =>
  new Blob([Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))]);

async function toPageFile({ name, mimeType, blob }: OutputFile) {
  const url = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(blob);
  });
  return { name, mimeType, base64: url.slice(url.indexOf(",") + 1) };
}

const inputs = new Map<string, InputFile>();
let cancel = () => {};

const operationPage: OperationPage = {
  addFile(file) {
    inputs.set(file.name, { id: file.name, name: file.name, blob: toBlob(file) });
  },
  async run(id, input) {
    const resolve = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(resolve);
      if (typeof value !== "object" || value === null) return value;
      if ("$file" in value) {
        const { $file, ...fields } = value;
        return { ...inputs.get($file as string), ...fields };
      }
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, resolve(item)]));
    };
    const job = jobRunner.start({ kind: "local", local: { id, validate() {} } }, resolve(input), {
      onProgress: ({ fraction }) => {
        document.body.dataset.fraction = String(fraction);
      },
    });
    cancel = () => job.cancel();
    try {
      const { files, warnings = [] } = await job.result;
      return { files: await Promise.all(files.map(toPageFile)), warnings };
    } catch (error) {
      if (error instanceof JobError) return { error: error.info };
      throw error;
    }
  },
  cancel: () => cancel(),
  async svgToPng(name) {
    const { png, removedReferences } = await svgToPng(inputs.get(name)!.blob);
    return { ...(await toPageFile({ name, mimeType: png.type, blob: png })), removedReferences };
  },
};

(window as unknown as { operationPage: OperationPage }).operationPage = operationPage;
document.body.dataset.ready = "true";
