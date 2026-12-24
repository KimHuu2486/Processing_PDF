import { useState, useSyncExternalStore } from "react";

import { useI18n } from "../platform/i18n";
import { uploadConsent } from "../platform/instance";
import { MAX_KEPT_MINUTES } from "../platform/policy";
import { FileName } from "../ui/files/FileName";
import { formatBytes } from "../ui/lib/format";
import { Button } from "../ui/primitives/Button";
import { Dialog } from "../ui/primitives/Dialog";

/** Asks before files leave the device, for every upload. There is no way to skip it. */
export function UploadConsentDialog() {
  const { t, locale, localized } = useI18n();
  const request = useSyncExternalStore(uploadConsent.subscribe, uploadConsent.current);
  // Keeps the text in place while the dialog fades out.
  const [shown, setShown] = useState(request);
  if (request && request !== shown) setShown(request);
  return (
    <Dialog
      role="alertdialog"
      title={t("core.consent.title")}
      isOpen={request !== null}
      onOpenChange={() => uploadConsent.answer(false)}
      footer={
        <>
          <Button onPress={() => uploadConsent.answer(false)}>{t("core.ui.cancel")}</Button>
          <Button variant="primary" onPress={() => uploadConsent.answer(true)}>
            {t("core.consent.confirm")}
          </Button>
        </>
      }
    >
      {shown && (
        <div className="grid gap-3">
          <p>{t("core.consent.text", { tool: localized(shown.tool), count: shown.files.length })}</p>
          {shown.steps && (
            <p>{t("core.consent.steps", { steps: shown.steps.map(localized).join(", ") })}</p>
          )}
          <ul className="grid max-h-40 gap-1 overflow-y-auto overscroll-contain text-text-2">
            {shown.files.map(({ name, blob }, index) => (
              <li key={index} className="flex min-w-0 gap-3">
                <FileName name={name} />
                <span className="shrink-0 tabular-nums">{formatBytes(blob.size, locale)}</span>
              </li>
            ))}
          </ul>
          <p>{t("core.consent.kept", { minutes: MAX_KEPT_MINUTES })}</p>
          {shown.hasPassword && <p>{t("core.consent.password")}</p>}
          <p>{t("core.consent.refuse")}</p>
        </div>
      )}
    </Dialog>
  );
}
