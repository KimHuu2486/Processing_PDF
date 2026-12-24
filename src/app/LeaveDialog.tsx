import { useI18n } from "../platform/i18n";
import { Button } from "../ui/primitives/Button";
import { Dialog } from "../ui/primitives/Dialog";

export interface LeaveDialogProps {
  isOpen: boolean;
  /** Also called with false when the dialog is dismissed. */
  onAnswer: (leave: boolean) => void;
}

/** Shown before edits, results or a running job would be lost. */
export function LeaveDialog({ isOpen, onAnswer }: LeaveDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog
      role="alertdialog"
      title={t("core.leave.title")}
      isOpen={isOpen}
      onOpenChange={() => onAnswer(false)}
      footer={
        <>
          <Button onPress={() => onAnswer(true)}>{t("core.leave.confirm")}</Button>
          <Button variant="primary" onPress={() => onAnswer(false)}>
            {t("core.leave.stay")}
          </Button>
        </>
      }
    >
      <p>{t("core.leave.text")}</p>
    </Dialog>
  );
}
