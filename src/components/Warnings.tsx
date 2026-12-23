import { HardDrive, LockKeyhole, ShieldCheck } from "lucide-react";
import { type ReactNode } from "react";
import {
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";

import { useI18n } from "../platform/i18n";
import { Button } from "./Button";
import { AlertDialog } from "./Dialog";
import { formatBytes } from "./formatBytes";

export interface PrivacyDialogProps {
  trigger?: ReactNode;
}

export function PrivacyDialog({ trigger }: PrivacyDialogProps) {
  const { t } = useI18n();
  return (
    <DialogTrigger>
      {trigger ?? (
        <Button variant="ghost" size="sm">
          <ShieldCheck className="size-4" aria-hidden="true" />
          {t("core.privacy.button")}
        </Button>
      )}
      <ModalOverlay
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]"
        isDismissable
      >
        <Modal className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl outline-none">
          <Dialog className="p-6 outline-none sm:p-7">
            <div className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <LockKeyhole className="size-6" aria-hidden="true" />
            </div>
            <Heading
              slot="title"
              className="mt-4 text-balance text-xl font-bold text-slate-950"
            >
              {t("core.privacy.title")}
            </Heading>
            <div className="mt-3 space-y-3 text-pretty text-sm leading-6 text-slate-600">
              <p>{t("core.privacy.processing")}</p>
              <p>{t("core.privacy.session")}</p>
            </div>
            <div className="mt-6 flex justify-end">
              <Button slot="close" variant="primary">
                {t("core.privacy.close")}
              </Button>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

export interface LargeFileWarningDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  totalBytes: number;
  totalPages?: number;
  onContinue: () => void;
  onCancel?: () => void;
}

export function LargeFileWarningDialog({
  isOpen,
  onOpenChange,
  totalBytes,
  totalPages,
  onContinue,
  onCancel,
}: LargeFileWarningDialogProps) {
  const { t, locale } = useI18n();
  const size = formatBytes(totalBytes);

  return (
    <AlertDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t("core.large.title")}
      description={
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-amber-950">
            <HardDrive
              className="mt-0.5 size-5 shrink-0"
              aria-hidden="true"
            />
            <p>
              {totalPages === undefined
                ? t("core.large.size", { size })
                : t("core.large.size-and-pages", {
                    size,
                    pages: totalPages.toLocaleString(locale),
                  })}
            </p>
          </div>
          <p>{t("core.large.risk")}</p>
        </div>
      }
      confirmLabel={t("core.large.continue")}
      onConfirm={onContinue}
      onCancel={onCancel}
    />
  );
}
