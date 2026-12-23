import { useI18n } from "../../platform/i18n";
import type { Mark } from "./marks";
import type { AnnotateMessages } from "./operation";

export interface MarkListProps {
  marks: readonly Mark[];
  labelOf: (mark: Mark) => string;
  onSelect: (mark: Mark) => void;
}

/** Every annotation by page, to find one without looking through the pages. */
export function MarkList({ marks, labelOf, onSelect }: MarkListProps) {
  const { t } = useI18n<AnnotateMessages>();
  if (marks.length === 0) return <p className="text-sm text-text-2">{t("annotate.list.none")}</p>;
  const pages = [...new Set(marks.map(({ pageIndex }) => pageIndex))].sort((a, b) => a - b);
  return (
    <div className="grid gap-3">
      {pages.map((pageIndex) => (
        <section key={pageIndex} aria-label={t("annotate.list.page", { page: pageIndex + 1 })}>
          <p className="text-sm text-text-2">{t("annotate.list.page", { page: pageIndex + 1 })}</p>
          <ul>
            {marks.filter((mark) => mark.pageIndex === pageIndex).map((mark) => (
              <li key={mark.id}>
                <button
                  type="button"
                  onClick={() => onSelect(mark)}
                  className="-mx-2 block min-h-11 w-[calc(100%+1rem)] cursor-pointer truncate rounded-md px-2 text-left hover:bg-text/8"
                >
                  {labelOf(mark)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
