import { useI18n } from "../../platform/i18n";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";

export interface StartOverDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => void;
}

/** Shown before starting over would lose edits or a result that was not downloaded. */
export function StartOverDialog({ isOpen, onOpenChange, onConfirm }: StartOverDialogProps) {
  const { t } = useI18n();
  return (
    <Dialog
      role="alertdialog"
      title={t("core.reset.title")}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      footer={
        <>
          <Button onPress={() => onOpenChange(false)}>{t("core.ui.cancel")}</Button>
          <Button
            variant="primary"
            onPress={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {t("core.reset.confirm")}
          </Button>
        </>
      }
    >
      <p>{t("core.reset.description")}</p>
    </Dialog>
  );
}
