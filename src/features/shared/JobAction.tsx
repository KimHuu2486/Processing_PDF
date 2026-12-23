import { useState } from "react";

import { useAvailableTools } from "../../app/localOnly";
import { sendFilesTo, toolsFor } from "../../app/openFiles";
import { useI18n } from "../../platform/i18n";
import { toPercent, type Progress } from "../../platform/job";
import { coreMessage, type Message } from "../../platform/messages";
import type { ToolManifest } from "../../platform/tool";
import { ActionBar, type ActionBarState, type ToolAction } from "../../ui/action/ActionBar";
import { formatBytes } from "../../ui/lib/format";
import type { StatusLineProps } from "../../ui/primitives/StatusLine";
import { StartOverDialog } from "./StartOverDialog";
import type { ToolJob } from "./useToolJob";
import { useZipDownload } from "./useZipDownload";

const PHASE_MESSAGES: Record<Progress["phase"], Message> = {
  waking: coreMessage("core.job.waking"),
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
  /** A limit of the result, shown with it. */
  note?: string;
  /** A way out of the current error, such as other settings. Offered before anything else. */
  remedy?: ToolAction;
  /** For hybrid tools: does the job in the browser when the server is slow to start or fails. */
  onUseBrowser?: () => void;
  /** False if no other tool can open the result, for example because it has a password. */
  hasNext?: boolean;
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
  note,
  remedy,
  onUseBrowser,
  hasNext = true,
  onStartOver,
}: JobActionProps) {
  const { t, text, locale, localized } = useI18n();
  const tools = useAvailableTools();
  const [isAsking, setAsking] = useState(false);
  const zip = useZipDownload(job.files, job.markSaved);

  const useBrowser = onUseBrowser && { label: t("core.server.use-browser"), onAction: onUseBrowser };

  function state(): ActionBarState {
    if (job.status === "processing") {
      const { progress } = job;
      if (progress?.phase === "waking" && progress.startedAt !== undefined) {
        return {
          kind: "waking",
          title: text(PHASE_MESSAGES.waking),
          detail: t("core.job.waking-detail"),
          startedAt: progress.startedAt,
          onCancel: job.cancel,
          useBrowser: useBrowser && {
            ...useBrowser,
            onAction: () => {
              job.cancel();
              useBrowser.onAction();
            },
          },
        };
      }
      return {
        kind: "processing",
        label: text(progress?.message ?? PHASE_MESSAGES[progress?.phase ?? "loading"]),
        value: progress ? (toPercent(progress) ?? null) : null,
        onCancel: job.cancel,
      };
    }
    if (job.status === "error" && job.error) {
      const { file, message, retryable, server } = job.error;
      const actions: ToolAction[] = [];
      if (remedy) actions.push(remedy);
      if (retryable) actions.push({ label: t("core.action.retry"), onAction: onRun });
      if (server && useBrowser) actions.push(useBrowser);
      if (actions.length === 0 || (remedy && !retryable)) {
        actions.push({ label: t("core.ui.close"), onAction: job.reset });
      }
      return {
        kind: "error",
        title: file ? t("core.result.failed-file", { file }) : t("core.result.failed"),
        detail: text(message),
        actions,
      };
    }
    if (job.status === "done") {
      const { files } = job;
      const [first] = files;
      const isSingle = files.length === 1;
      const startOver = {
        label: t("core.result.start-over"),
        onAction: () => (job.isUnsaved ? setAsking(true) : onStartOver()),
      };
      const results = files.map(({ name, blob, mimeType }) => new File([blob], name, { type: mimeType }));
      const warnings = job.warnings.map(text);
      const title = job.title ? text(job.title) : doneTitle;
      const facts = job.notes.map(text);
      if (zip.status === "failed") warnings.push(t("core.result.zip-failed"));
      // The screen itself shows what was found, and there is nothing to download.
      if (!first) return { kind: "done", title, facts, note, warnings, startOver };
      return {
        kind: "done",
        title,
        detail: isSingle ? `${first.name}, ${formatBytes(first.size, locale)}` : undefined,
        facts,
        note,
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
          items: (hasNext ? toolsFor(tools, results) : [])
            .filter(({ id }) => id !== tool.id)
            .map(({ id, title, icon }) => ({
              id,
              label: localized(title),
              icon,
              onAction: () => sendFilesTo(id, results),
            })),
        },
        startOver,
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
      <StartOverDialog isOpen={isAsking} onOpenChange={setAsking} onConfirm={onStartOver} />
    </div>
  );
}
