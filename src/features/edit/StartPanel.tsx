import { ImagePlus } from "lucide-react";

import { useI18n } from "../../platform/i18n";
import type { Message } from "../../platform/messages";
import { FileButton } from "../../ui/files/FileButton";
import { Button } from "../../ui/primitives/Button";
import { Select } from "../../ui/primitives/Select";
import { StatusLine } from "../../ui/primitives/StatusLine";
import { type Mode, type Shape, SHAPES } from "./modes";
import type { EditMessages } from "./operation";

export interface StartPanelProps {
  mode: Exclude<Mode, "select">;
  shape: Shape;
  onShapeChange: (shape: Shape) => void;
  onAddInMiddle: () => void;
  onPicture: (file: File) => void;
  pictureError: Message | null;
  /** Number of lines that can be replaced; null while the page is read. */
  lineCount: number | null;
}

/** What the active tool does and how to use it without drawing. */
export function StartPanel({ mode, shape, onShapeChange, onAddInMiddle, onPicture, pictureError, lineCount }: StartPanelProps) {
  const { t, text } = useI18n<EditMessages>();
  if (mode === "image") {
    return (
      <div className="grid justify-items-start gap-2">
        <FileButton icon={ImagePlus} accept={["image/jpeg", "image/png", ".jpg", ".jpeg", ".png"]} onFiles={([file]) => onPicture(file)}>
          {t("edit.choose-image")}
        </FileButton>
        {pictureError ? <StatusLine tone="error" text={text(pictureError)} /> : <p className="text-sm text-text-2">{t("edit.start.image")}</p>}
      </div>
    );
  }
  if (mode === "replace") {
    return (
      <>
        {lineCount === null && <StatusLine text={t("edit.reading-lines")} />}
        {lineCount === 0 ? <StatusLine text={t("edit.no-lines")} /> : <p>{t("edit.start.replace")}</p>}
        <p className="text-sm text-text-2">{t("edit.old-text-stays")}</p>
      </>
    );
  }
  return (
    <>
      <p>{t(`edit.start.${mode}`)}</p>
      {mode === "shape" && (
        <Select
          label={t("edit.shape")}
          value={shape}
          onChange={onShapeChange}
          options={SHAPES.map((id) => ({ id, label: t(`edit.shape.${id}`) }))}
        />
      )}
      {mode === "shape" && shape === "cover" && <p className="text-sm text-text-2">{t("edit.cover-stays")}</p>}
      <div>
        <Button onPress={onAddInMiddle}>{t("edit.add-in-middle")}</Button>
      </div>
    </>
  );
}
