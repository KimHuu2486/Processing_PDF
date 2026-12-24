import type { useI18n } from "../../platform/i18n";
import { formatBytes } from "../../ui/lib/format";
import type { BatchRow, Remark } from "./batch";

type Words = Pick<ReturnType<typeof useI18n>, "t" | "text" | "localized" | "locale">;

const MOST_NAMES = 3;

/** Says each remark once, with the files it is about. */
export function gatherRemarks(rows: readonly BatchRow[], kind: "notes" | "warnings", words: Words): string[] {
  const { t, text, localized } = words;
  const found = new Map<string, Set<string>>();
  for (const row of rows) {
    for (const { step, message } of row[kind] as readonly Remark[]) {
      const said = text(message);
      const key = step ? t("core.batch.label", { label: localized(step), message: said }) : said;
      found.set(key, (found.get(key) ?? new Set()).add(row.name));
    }
  }
  if (rows.length === 1) return [...found.keys()];
  return [...found].map(([message, names]) => {
    const shown = [...names].slice(0, MOST_NAMES).join(", ");
    const count = names.size - MOST_NAMES;
    return count > 0
      ? t("core.batch.files-more", { message, files: shown, count })
      : t("core.batch.files", { message, files: shown });
  });
}

/** Why a file failed, with the step where it happened. */
export function describeFailure({ error, failedStep }: BatchRow, { t, text, localized }: Words): string {
  if (!error) return t("core.batch.stopped");
  const message = text(error.message);
  return failedStep ? t("core.batch.label", { label: localized(failedStep), message }) : message;
}

export function describeResult({ files }: BatchRow, { t, locale }: Words): string {
  const size = formatBytes(files.reduce((sum, file) => sum + file.size, 0), locale);
  return files.length === 1
    ? t("core.batch.done", { size })
    : t("core.batch.done-many", { count: files.length, size });
}
