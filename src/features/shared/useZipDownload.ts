import { useEffect, useRef, useState } from "react";

import { suffixedFileName } from "../../pdf/naming";
import { jobRunner } from "../../platform/instance";
import type { Execution, JobHandle } from "../../platform/runner";
import type { ResultFile } from "../../platform/useJob";
import { zipOperation, type ZipInput } from "./zip";

const execution: Execution<ZipInput> = { kind: "local", local: zipOperation };
/** Safari reads the URL after the click, so it stays valid for a while. */
const URL_LIFETIME_MS = 60_000;

function save(name: string, blob: Blob) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), URL_LIFETIME_MS);
}

/** Packs the files into one ZIP and downloads it. Only runs when the user asks. */
export function useZipDownload(files: readonly ResultFile[], onSaved: () => void, zipName?: string) {
  const [status, setStatus] = useState<"idle" | "packing" | "failed">("idle");
  const active = useRef<JobHandle | null>(null);
  useEffect(
    () => () => {
      active.current?.cancel();
      active.current = null;
    },
    [],
  );

  function start() {
    if (active.current) return;
    setStatus("packing");
    const job = jobRunner.start(execution, {
      files: files.map(({ name, blob, url }) => ({ id: url, name, blob })),
      outputName: zipName ?? suffixedFileName(files[0].name, "", ".zip"),
    });
    active.current = job;
    job.result.then(
      ({ files: [zip] }) => {
        if (active.current !== job) return;
        active.current = null;
        setStatus("idle");
        save(zip.name, zip.blob);
        onSaved();
      },
      (error: unknown) => {
        if (active.current !== job) return;
        active.current = null;
        console.error("Could not make the ZIP", error);
        setStatus("failed");
      },
    );
  }

  return { status, start };
}
