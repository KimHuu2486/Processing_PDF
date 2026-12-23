import { useState } from "react";

import { sendFilesTo, toolsFor } from "../../app/openFiles";
import { useI18n } from "../../platform/i18n";
import { toPercent, type Progress } from "../../platform/job";
import { coreMessage, type Message } from "../../platform/messages";
import { tools } from "../../platform/registry";
import type { ToolManifest } from "../../platform/tool";
import { ActionBar, type ActionBarState } from "../../ui/action/ActionBar";
import { formatBytes } from "../../ui/lib/format";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import type { StatusLineProps } from "../../ui/primitives/StatusLine";
import type { ToolJob } from "./useToolJob";
import { useZipDownload } from "./useZipDownload";

const PHASE_MESSAGES: Record<Progress["phase"], Message> = {
  queued: coreMessage("core.job.queued"),
  uploading: coreMessage("core.job.uploading"),
  loading: coreMessage("core.job.preparing"),
  processing: coreMessage("core.job.processing"),
  saving: coreMessage("core.job.saving"),
};

export interface JobActionProps {
  tool: Pick<ToolManifest, "id">;
  job: ToolJob;
  /** The button, a verb with its object: "Merge PDF". */
  label: string;
  /** What the user must still do before the button can run. */
  missing?: string;
  /** For example "3 pages deleted" with an undo action. */
  status?: StatusLineProps;
  onRun: () => void;
  /** The result in the same words as the button: "3 files merged". */
  doneTitle: string;
  /** Empties the tool. */
  onStartOver: () => void;
}

/** The action area of every tool: button, progress, result, warnings and what comes next. */
export function JobAction({
  tool,
  job,
  label,
  missing,
  status,
  onRun,
  doneTitle,
  onStartOver,
}: JobActionProps) {
  const { t, text, locale, localized } = useI18n();
  const [isAsking, setAsking] = useState(false);
  const zip = useZipDownload(job.files, job.markSaved);

  function state(): ActionBarState {
    if (job.status === "processing") {
      const { progress } = job;
      return {
        kind: "processing",
        label: text(progress?.message ?? PHASE_MESSAGES[progress?.phase ?? "loading"]),
        value: progress ? (toPercent(progress) ?? null) : null,
        onCancel: job.cancel,
      };
    }
    if (job.status === "error" && job.error) {
      const { file, message, retryable } = job.error;
      return {
        kind: "error",
        title: file ? t("core.result.failed-file", { file }) : t("core.result.failed"),
        detail: text(message),
        actions: retryable
          ? [{ label: t("core.action.retry"), onAction: onRun }]
          : [{ label: t("core.ui.close"), onAction: job.reset }],
      };
    }
    if (job.status === "done") {
      const { files } = job;
      const [first] = files;
      const isSingle = files.length === 1;
      const results = files.map(({ name, blob, mimeType }) => new File([blob], name, { type: mimeType }));
      const warnings = job.warnings.map(text);
      if (zip.status === "failed") warnings.push(t("core.result.zip-failed"));
      return {
        kind: "done",
        title: doneTitle,
        detail: isSingle ? `${first.name}, ${formatBytes(first.size, locale)}` : undefined,
        warnings,
        download: isSingle
          ? { label: t("core.result.download"), href: first.url, fileName: first.name }
          : {
              label: t(zip.status === "packing" ? "core.result.zipping" : "core.result.download-all"),
              onAction: zip.start,
            },
        files: isSingle
          ? undefined
          : files.map(({ name, url, size }) => ({
              id: url,
              name,
              detail: formatBytes(size, locale),
              href: url,
            })),
        next: {
          label: t(isSingle ? "core.result.next" : "core.result.next-many"),
          items: toolsFor(tools, results)
            .filter(({ id }) => id !== tool.id)
            .map(({ id, title, icon }) => ({
              id,
              label: localized(title),
              icon,
              onAction: () => sendFilesTo(id, results),
            })),
        },
        startOver: {
          label: t("core.result.start-over"),
          onAction: () => (job.isUnsaved ? setAsking(true) : onStartOver()),
        },
      };
    }
    return {
      kind: "ready",
      action: { label, onAction: onRun },
      missing,
      status: status ?? (job.wasCancelled ? { text: t("core.job.cancelled") } : undefined),
    };
  }

  return (
    <div
      onClickCapture={(event) => {
        if ((event.target as Element).closest("a[download]")) job.markSaved();
      }}
    >
      <ActionBar state={state()} />
      <Dialog
        role="alertdialog"
        title={t("core.reset.title")}
        isOpen={isAsking}
        onOpenChange={setAsking}
        footer={
          <>
            <Button onPress={() => setAsking(false)}>{t("core.ui.cancel")}</Button>
            <Button
              variant="primary"
              onPress={() => {
                setAsking(false);
                onStartOver();
              }}
            >
              {t("core.reset.confirm")}
            </Button>
          </>
        }
      >
        <p>{t("core.reset.description")}</p>
      </Dialog>
    </div>
  );
}
