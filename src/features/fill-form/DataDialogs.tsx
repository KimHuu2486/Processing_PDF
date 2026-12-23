import { useState } from "react";

import type { FormDataFormat } from "../../pdf/formData";
import { useI18n } from "../../platform/i18n";
import { FileButton } from "../../ui/files/FileButton";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { Segmented } from "../../ui/primitives/Segmented";
import { StatusLine } from "../../ui/primitives/StatusLine";
import type { FillFormMessages } from "./operation";

interface DataDialogProps {
  isOpen: boolean;
  onClose: () => void;
  isBusy: boolean;
  problem: string | null;
}

const FORMATS = [{ id: "csv", label: "CSV" }, { id: "json", label: "JSON" }, { id: "xfdf", label: "XFDF" }] as const satisfies readonly { id: FormDataFormat; label: string }[];

export function ImportDialog({ isOpen, onClose, isBusy, problem, onFile }: DataDialogProps & { onFile: (file: File) => void }) {
  const { t } = useI18n<FillFormMessages>();
  return (
    <Dialog
      title={t("fill-form.import.title")}
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      footer={
        <>
          <Button onPress={onClose}>{t("core.ui.cancel")}</Button>
          <FileButton variant="primary" accept={[".json", ".csv", ".xfdf"]} isDisabled={isBusy} onFiles={([file]) => onFile(file)}>
            {t("fill-form.import.choose")}
          </FileButton>
        </>
      }
    >
      <p>{t("fill-form.import.help")}</p>
      {problem && <StatusLine tone="error" text={problem} />}
    </Dialog>
  );
}

export function ExportDialog({ isOpen, onClose, isBusy, problem, onExport }: DataDialogProps & { onExport: (format: FormDataFormat) => void }) {
  const { t } = useI18n<FillFormMessages>();
  const [format, setFormat] = useState<FormDataFormat>("csv");
  return (
    <Dialog
      title={t("fill-form.export.title")}
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      footer={
        <>
          <Button onPress={onClose}>{t("core.ui.cancel")}</Button>
          <Button variant="primary" isDisabled={isBusy} onPress={() => onExport(format)}>
            {t("fill-form.export.action")}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Segmented label={t("fill-form.export.format")} value={format} onChange={setFormat} options={FORMATS} />
        <p className="text-sm text-text-2">{t(`fill-form.export.help.${format}`)}</p>
        <p className="text-sm text-text-2">{t("fill-form.export.current")}</p>
        {problem && <StatusLine tone="error" text={problem} />}
      </div>
    </Dialog>
  );
}
