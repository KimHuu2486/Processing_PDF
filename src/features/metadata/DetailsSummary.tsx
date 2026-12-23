import type { ReactNode } from "react";

import type { DocumentDetails } from "../../pdf/metadata";
import { useI18n } from "../../platform/i18n";
import { formatBytes, formatNumber } from "../../ui/lib/format";
import { pointsToMm } from "../shared/units";
import type { MetadataMessages } from "./operation";

/** Files with many sizes would push the form away. */
const SHOWN_SIZES = 3;

/** What can be read about a document but not changed here. */
export function DetailsSummary({ details }: { details: DocumentDetails }) {
  const { t, locale } = useI18n<MetadataMessages>();
  const date = (iso: string | undefined) => {
    const time = iso ? new Date(iso) : null;
    return time && !Number.isNaN(time.getTime())
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time)
      : undefined;
  };
  const mm = (points: number) => formatNumber(Math.round(pointsToMm(points)), locale);
  const hiddenSizes = details.pageSizes.length - SHOWN_SIZES;
  const yesOrNo = (value: boolean) => t(value ? "metadata.yes" : "metadata.no");

  const rows: [label: string, value: ReactNode][] = [
    [t("metadata.pages"), formatNumber(details.pageCount, locale)],
    [
      t("metadata.page-size"),
      <>
        {details.pageSizes.slice(0, SHOWN_SIZES).map(({ width, height, count }) => (
          <span key={`${width}x${height}`} className="block">
            {t(details.pageSizes.length > 1 ? "metadata.size-of-pages" : "metadata.size", {
              width: mm(width),
              height: mm(height),
              count,
            })}
          </span>
        ))}
        {hiddenSizes > 0 && <span className="block">{t("metadata.more-sizes", { count: hiddenSizes })}</span>}
      </>,
    ],
    [t("metadata.file-size"), formatBytes(details.fileSize, locale)],
    [t("metadata.created"), date(details.creationDate)],
    [t("metadata.modified"), date(details.modificationDate)],
    [t("metadata.version"), details.pdfVersion],
    [t("metadata.form"), yesOrNo(details.hasForm)],
    [t("metadata.attachments"), yesOrNo(details.hasAttachments)],
    [t("metadata.tagged"), yesOrNo(details.isTagged)],
    ...details.custom.map(({ key, value }): [string, string] => [key, value]),
  ];

  return (
    <dl className="grid min-w-0 divide-y divide-border rounded-md border border-border bg-surface">
      {rows.map(([label, value], index) => (
        // Entries of other apps may repeat a name.
        <div key={index} className="grid min-w-0 grid-cols-2 gap-3 px-3 py-2 md:grid-cols-[14rem_1fr]">
          <dt className="min-w-0 wrap-anywhere text-text-2">{label}</dt>
          <dd className="min-w-0 wrap-anywhere">{value ?? t("metadata.unknown")}</dd>
        </div>
      ))}
    </dl>
  );
}
