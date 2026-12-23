import { Button, InlineError, LargeFileWarningDialog } from "../../components";
import { useI18n } from "../../platform/i18n";
import type { FileAdmissionState } from "./useFileAdmission";

export function FileAdmissionFeedback({ admission }: { admission: FileAdmissionState }) {
  const { t, text } = useI18n();
  return (
    <>
      {admission.errors.length > 0 && (
        <InlineError
          title={t("core.input.some-rejected")}
          message={<ul className="list-disc space-y-1 break-words pl-5">
            {admission.errors.map((error, index) => <li key={index}>{t("core.error.in-file", { file: error.name, message: text(error.message) })}</li>)}
          </ul>}
          onDismiss={admission.dismissErrors}
        />
      )}
      {admission.isReading && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600" role="status">
            {t("core.input.checking", {
              current: Math.min(admission.progress.completed + 1, admission.progress.total),
              total: admission.progress.total,
            })}
          </p>
          <Button variant="secondary" onPress={admission.cancel}>{t("core.input.cancel")}</Button>
        </div>
      )}
      <LargeFileWarningDialog
        isOpen={admission.warning !== null}
        onOpenChange={(open) => { if (!open) admission.dismissWarning(); }}
        totalBytes={admission.warning?.totalBytes ?? 0}
        totalPages={admission.warning?.totalPages || undefined}
        onContinue={() => { void admission.continueReading(); }}
        onCancel={admission.cancel}
      />
    </>
  );
}
