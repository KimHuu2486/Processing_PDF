import { Zip, ZipPassThrough } from "fflate";

import { coreMessage } from "../../platform/messages";
import { defineOperation } from "../../platform/operation";
import { freeName } from "./freeName";
import { zipOperation } from "./zip";

/** Stores the files as they are: PDFs and images are already compressed. */
export default defineOperation(zipOperation, async ({ files, outputName }, { progress }) => {
  // The browser can move the data of a Blob out of memory, so only one file is held at a time.
  const finished: Blob[] = [];
  let parts: Uint8Array<ArrayBuffer>[] = [];
  const store = () => {
    finished.push(new Blob(parts));
    parts = [];
  };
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
    store();
    progress({
      phase: "processing",
      fraction: (index + 1) / files.length,
      message: coreMessage("core.result.zipping"),
    });
  }
  archive.end();
  store();
  const mimeType = "application/zip";
  return { files: [{ name: outputName, mimeType, blob: new Blob(finished, { type: mimeType }) }] };
});
