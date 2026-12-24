import { useI18n } from "../../platform/i18n";
import { formatBytes } from "../../ui/lib/format";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import type { FileAdmissionState } from "./useFileAdmission";

/** Reading progress, files that could not be opened, and the question about very large input. */
export function AdmissionStatus({ admission }: { admission: FileAdmissionState }) {
  const { t, text, locale } = useI18n();
  const { errors, progress, warning } = admission;
  const size = formatBytes(warning?.totalBytes ?? 0, locale);
  return (
    <>
      {admission.isReading && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-text-2">
            {t("core.input.checking", {
              current: Math.min(progress.completed + 1, progress.total),
              total: progress.total,
            })}
          </p>
          <Button onPress={admission.cancel}>{t("core.input.cancel")}</Button>
        </div>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="grid gap-1 text-sm text-danger">
          {errors.map(({ name, message }, index) => (
            <li key={index} className="min-w-0 wrap-anywhere">
              {t("core.error.in-file", { file: name, message: text(message) })}
            </li>
          ))}
        </ul>
      )}
      <Dialog
        role="alertdialog"
        title={t("core.large.title")}
        isOpen={warning !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) admission.dismissWarning();
        }}
        footer={
          <>
            <Button onPress={admission.cancel}>{t("core.ui.cancel")}</Button>
            <Button variant="primary" onPress={() => void admission.continueReading()}>
              {t("core.large.continue")}
            </Button>
          </>
        }
      >
        <p>
          {warning?.totalPages
            ? t("core.large.size-and-pages", { size, pages: warning.totalPages })
            : t("core.large.size", { size })}{" "}
          {t("core.large.risk")}
        </p>
      </Dialog>
    </>
  );
}
