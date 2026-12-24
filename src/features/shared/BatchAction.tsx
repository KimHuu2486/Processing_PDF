import { useState } from "react";

import { useI18n } from "../../platform/i18n";
import { toPercent } from "../../platform/job";
import type { ToolManifest } from "../../platform/tool";
import { ActionBar, type ActionBarState } from "../../ui/action/ActionBar";
import { formatBytes } from "../../ui/lib/format";
import { PHASE_MESSAGES } from "./phaseMessages";
import { describeFailure, gatherRemarks } from "./remarks";
import { StartOverDialog } from "./StartOverDialog";
import type { BatchView } from "./useBatch";
import { useNextTools } from "./useNextTools";
import { downloadedUrl } from "./useSavedFiles";
import { useZipDownload } from "./useZipDownload";

export interface BatchActionProps {
  tool: Pick<ToolManifest, "id">;
  batch: BatchView;
  /** The button, a verb with its object. */
  label: string;
  /** What the user must still do before the button can run. */
  missing?: string;
  onRun: () => void;
  /** Replaces "3 files done". */
  doneTitle?: string;
  /** A limit of the results, shown with them. */
  note?: string;
  /** Without the extension. */
  zipName?: string;
  /** False if no other tool can open the results. */
  hasNext?: boolean;
  onStartOver: () => void;
}

/** The action area for several files: progress of the whole run, results and what went wrong. */
export function BatchAction({
  tool,
  batch,
  label,
  missing,
  onRun,
  doneTitle,
  note,
  zipName = tool.id,
  hasNext = true,
  onStartOver,
}: BatchActionProps) {
  const words = useI18n();
  const { t, text, locale } = words;
  const nextTools = useNextTools();
  const [isAsking, setAsking] = useState(false);
  const zip = useZipDownload(batch.files, batch.markSaved, `${zipName}.zip`);
  const { rows, files } = batch;

  function state(): ActionBarState {
    if (batch.isRunning) {
      const index = Math.max(0, rows.findIndex(({ status }) => status === "working"));
      const progress = rows[index]?.progress;
      const handled = rows.filter(({ status }) => status !== "waiting" && status !== "working").length;
      const share = progress && progress.phase !== "uploading" ? (toPercent(progress) ?? 0) : 0;
      const step =
        batch.status === "asking"
          ? t("core.job.consent")
          : text(progress?.message ?? PHASE_MESSAGES[progress?.phase ?? "loading"]);
      return {
        kind: "processing",
        label:
          batch.status === "asking" || rows.length === 1
            ? step
            : t("core.batch.progress", { current: index + 1, total: rows.length, step }),
        value: batch.status === "asking" ? null : ((handled + share / 100) / rows.length) * 100,
        onCancel: batch.cancel,
      };
    }
    if (batch.status === "finished") {
      const undone = rows.filter(({ status }) => status !== "done");
      const failed = undone.filter(({ status }) => status === "failed");
      const done = rows.length - undone.length;
      const warnings = gatherRemarks(rows, "warnings", words);
      if (zip.status === "failed") warnings.push(t("core.result.zip-failed"));
      const isSingle = files.length === 1;
      const result = {
        facts: gatherRemarks(rows, "notes", words),
        warnings,
        note: done > 0 ? note : undefined,
        download:
          files.length === 0
            ? undefined
            : isSingle
              ? { label: t("core.result.download"), href: files[0].url, fileName: files[0].name }
              : {
                  label: t(zip.status === "packing" ? "core.result.zipping" : "core.result.download-all"),
                  onAction: zip.start,
                },
        files: isSingle
          ? undefined
          : files.map(({ name, url, size }) => ({ id: url, name, detail: formatBytes(size, locale), href: url })),
        next:
          files.length === 0
            ? undefined
            : {
                label: t(isSingle ? "core.result.next" : "core.result.next-many"),
                items: hasNext ? nextTools(tool.id, files) : [],
              },
        startOver: {
          label: t("core.result.start-over"),
          onAction: () => (batch.isUnsaved ? setAsking(true) : onStartOver()),
        },
      };
      if (undone.length === 0) {
        return {
          kind: "done",
          title: doneTitle ?? t("core.batch.done-title", { count: rows.length }),
          detail: isSingle ? `${files[0].name}, ${formatBytes(files[0].size, locale)}` : undefined,
          ...result,
        };
      }
      function title() {
        if (done === 0) return t("core.batch.none");
        if (failed.length === 0) return t("core.batch.unfinished", { done, left: undone.length });
        return t("core.batch.partial", { done, failed: undone.length });
      }
      return {
        kind: "partial",
        title: title(),
        failures: undone.map((row) => ({ id: row.id, name: row.name, reason: describeFailure(row, words) })),
        retry: {
          label: t(failed.length > 0 ? "core.batch.retry" : "core.batch.resume"),
          onAction: batch.retry,
        },
        ...result,
      };
    }
    if (batch.error) {
      const { message, retryable } = batch.error;
      return {
        kind: "error",
        title: t("core.result.failed"),
        detail: text(message),
        actions: [
          retryable
            ? { label: t("core.action.retry"), onAction: onRun }
            : { label: t("core.ui.close"), onAction: batch.reset },
        ],
      };
    }
    return {
      kind: "ready",
      action: { label, onAction: onRun },
      missing,
      status: batch.wasCancelled ? { text: t("core.job.cancelled") } : undefined,
    };
  }

  return (
    <div
      onClickCapture={(event) => {
        const url = downloadedUrl(event.target);
        if (url !== null) batch.markSaved(url);
      }}
    >
      <ActionBar state={state()} />
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={onStartOver} />
    </div>
  );
}
