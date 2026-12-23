import { useI18n } from "../../platform/i18n";
import { shortened } from "./findings";
import type { CompareMessages, TextChange } from "./operation";

/** Removed and added words in their place. Lines and spoken labels carry the meaning, not only colour. */
export function TextChanges({ changes }: { changes: readonly TextChange[] }) {
  const { t } = useI18n<CompareMessages>();
  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="font-semibold">{t("compare.text")}</h3>
      <p
        // Long text scrolls, also with the keyboard.
        tabIndex={0}
        role="group"
        aria-label={t("compare.text")}
        className="max-h-72 min-w-0 overflow-y-auto overscroll-contain rounded-md border border-border bg-surface p-3 wrap-anywhere"
      >
        {changes.map(({ kind, text }, index) => {
          if (kind === "same") {
            return <span key={index}>{shortened(text, index === 0, index === changes.length - 1)} </span>;
          }
          const Tag = kind === "removed" ? "del" : "ins";
          return (
            <span key={index}>
              <Tag className={kind === "removed" ? "text-danger line-through" : "text-success underline underline-offset-4"}>
                <span className="sr-only">
                  {t(kind === "removed" ? "compare.removed-text" : "compare.added-text")}:{" "}
                </span>
                {text}
              </Tag>{" "}
            </span>
          );
        })}
      </p>
    </section>
  );
}
