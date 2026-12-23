import { Zip, ZipPassThrough } from "fflate";

import { coreMessage } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { zipOperation } from "./zip";

/** `a.pdf` becomes `a (2).pdf` when taken. Systems that ignore case see one name. */
function freeName(name: string, taken: Set<string>): string {
  const dot = name.lastIndexOf(".");
  const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let free = name;
  for (let copy = 2; taken.has(free.toLowerCase()); copy++) free = `${base} (${copy})${extension}`;
  taken.add(free.toLowerCase());
  return free;
}

/** Stores the files as they are: PDFs and images are already compressed. */
export default defineOperation(zipOperation, async ({ files, outputName }, { progress }) => {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let failure: Error | null = null;
  const archive = new Zip((error, chunk) => {
    if (error) failure = error;
    else parts.push(chunk as Uint8Array<ArrayBuffer>);
  });
  const taken = new Set<string>();
  for (const [index, file] of files.entries()) {
    const entry = new ZipPassThrough(freeName(file.name, taken));
    archive.add(entry);
    entry.push(new Uint8Array(await file.blob.arrayBuffer()), true);
    if (failure) throw failure;
    progress({
      phase: "processing",
      fraction: (index + 1) / files.length,
      message: coreMessage("core.result.zipping"),
    });
  }
  archive.end();
  const mimeType = "application/zip";
  return { files: [{ name: outputName, mimeType, blob: new Blob(parts, { type: mimeType }) }] };
});
