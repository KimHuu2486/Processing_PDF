import { useState } from "react";

import { cn } from "../../lib/cn";
import { useI18n } from "../../platform/i18n";
import { PagePreview } from "../shared/PagePreview";
import { changeKinds } from "./findings";
import type { CompareMessages, ComparisonReport } from "./operation";
import { TextChanges } from "./TextChanges";

export interface ChangesProps {
  before: File;
  after: File;
  report: ComparisonReport;
}

/** The pages that differ, and the selected one from both files side by side. */
export function Changes({ before, after, report }: ChangesProps) {
  const { t } = useI18n<CompareMessages>();
  const changed = report.pages.flatMap((page, index) => (page.status === "same" ? [] : [{ page, number: index + 1 }]));
  const [selected, setSelected] = useState(0);
  if (changed.length === 0) return null;

  const sameCount = report.pages.length - changed.length;
  const { page, number } = changed[selected];
  const panes = [
    { role: t("compare.before"), file: before, isThere: page.status !== "added" },
    { role: t("compare.after"), file: after, isThere: page.status !== "removed" },
  ];
  return (
    <section className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-2">
        <h2 className="font-semibold">{t("compare.changes")}</h2>
        <ul className="max-h-60 min-w-0 overflow-y-auto overscroll-contain rounded-md border border-border bg-surface">
          {changed.map((item, index) => (
            <li key={item.number} className="border-b border-border last:border-b-0">
              <button
                type="button"
                aria-pressed={index === selected}
                onClick={() => setSelected(index)}
                className={cn(
                  "flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 px-3 py-2 text-left hover:bg-text/8 focus-visible:-outline-offset-2",
                  index === selected && "bg-select-subtle inset-ring inset-ring-select",
                )}
              >
                <span className="font-medium tabular-nums">{t("compare.page", { page: item.number })}</span>
                <span className="text-sm text-text-2">
                  {changeKinds(item.page).map((kind) => t(`compare.kind.${kind}`)).join(", ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {sameCount > 0 && <p className="text-sm text-text-2">{t("compare.same-pages", { count: sameCount })}</p>}
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {panes.map(({ role, file, isThere }) => (
          <figure key={role} className="grid min-w-0 content-start gap-2">
            <figcaption className="text-sm text-text-2">
              {t("compare.pane", { role, page: number })}
            </figcaption>
            {isThere ? (
              <PagePreview file={file} page={number}>
                {({ width, height }) =>
                  page.regions.map((region, index) => (
                    <div
                      key={index}
                      aria-hidden="true"
                      className="pointer-events-none absolute bg-[#c62828]/10 outline-2 outline-offset-2 outline-[#c62828]"
                      style={{
                        left: `${(region.x / width) * 100}%`,
                        top: `${(region.y / height) * 100}%`,
                        width: `${(region.width / width) * 100}%`,
                        height: `${(region.height / height) * 100}%`,
                      }}
                    />
                  ))
                }
              </PagePreview>
            ) : (
              <p className="rounded-md border border-border bg-surface p-3 text-text-2">
                {t("compare.missing-page", { page: number })}
              </p>
            )}
          </figure>
        ))}
      </div>
      {page.text.length > 0 && <TextChanges key={number} changes={page.text} />}
    </section>
  );
}
