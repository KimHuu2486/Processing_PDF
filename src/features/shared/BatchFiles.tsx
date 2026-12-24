import { CircleX } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "../../platform/i18n";
import { toPercent } from "../../platform/job";
import { FileList, type FileListItem } from "../../ui/files/FileList";
import { formatPercent } from "../../ui/lib/format";
import type { BatchRow } from "./batch";
import { PHASE_MESSAGES } from "./phaseMessages";
import { describeFailure, describeResult } from "./remarks";
import type { BatchView } from "./useBatch";

export interface BatchFilesProps {
  items: readonly { id: string; name: string; detail: string; thumbnail?: ReactNode }[];
  batch: BatchView;
  onRemove: (id: string) => void;
  /** Leave out when the order does not matter. */
  onMove?: (from: number, to: number) => void;
  isDisabled?: boolean;
}

/** The open files of a tool. While and after a run, every row says how its file is doing. */
export function BatchFiles({ items, batch, onRemove, onMove, isDisabled }: BatchFilesProps) {
  const words = useI18n();
  const { t, text, locale } = words;

  function describe(row: BatchRow): Partial<FileListItem> {
    switch (row.status) {
      case "waiting":
        return { detail: t("core.batch.waiting") };
      case "working": {
        const { progress } = row;
        const percent = progress && toPercent(progress);
        const step = text(progress?.message ?? PHASE_MESSAGES[progress?.phase ?? "loading"]);
        return { detail: percent === undefined || percent === null ? step : `${step} ${formatPercent(percent, locale)}` };
      }
      case "done":
        return { detail: describeResult(row, words), isDone: true };
      case "failed":
        return { problem: describeFailure(row, words) };
      case "stopped":
        return { detail: t("core.batch.stopped") };
    }
  }

  return (
    <FileList
      items={items.map((item) => {
        const row = batch.rows.find(({ id }) => id === item.id);
        const canCancel = batch.isRunning && (row?.status === "waiting" || row?.status === "working");
        return {
          ...item,
          ...(row && describe(row)),
          actions: canCancel
            ? [
                {
                  id: "cancel",
                  label: t("core.batch.cancel-one"),
                  icon: CircleX,
                  onAction: () => batch.cancelOne(item.id),
                },
              ]
            : undefined,
        };
      })}
      onMove={batch.isRunning ? undefined : onMove}
      onRemove={batch.isRunning ? undefined : onRemove}
      isDisabled={isDisabled}
    />
  );
}
