import { useI18n } from "../platform/i18n";
import { FileName } from "../ui/files/FileName";
import { formatBytes } from "../ui/lib/format";
import { Button } from "../ui/primitives/Button";
import { Dialog } from "../ui/primitives/Dialog";
import { useAvailableTools } from "./localOnly";
import { sendFilesTo, toolsFor } from "./openFiles";

export interface OpenFilesDialogProps {
  /** Empty while the dialog is closed. */
  files: readonly File[];
  /** The tool that already has the files. */
  exclude?: string;
  onClose: () => void;
}

/** Asks what to do with files that were opened before a tool was chosen. */
export function OpenFilesDialog({ files, exclude, onClose }: OpenFilesDialogProps) {
  const { t, locale, localized } = useI18n();
  const tools = useAvailableTools();
  const isOne = files.length === 1;
  const matches = toolsFor(tools, files).filter(({ id }) => id !== exclude);
  return (
    <Dialog
      isOpen={files.length > 0}
      onOpenChange={onClose}
      title={isOne ? t("core.open.title") : t("core.open.title-many", { count: files.length })}
    >
      <ul className="grid max-h-32 gap-1 overflow-y-auto overscroll-contain text-text-2">
        {files.map((file, index) => (
          <li key={index} className="flex min-w-0 gap-3">
            <FileName name={file.name} />
            <span className="shrink-0 tabular-nums">{formatBytes(file.size, locale)}</span>
          </li>
        ))}
      </ul>
      {matches.length === 0 ? (
        <p className="mt-4">{t(isOne ? "core.open.none" : "core.open.none-many")}</p>
      ) : (
        <ul className="-mx-3 mt-3 grid">
          {matches.map((tool) => (
            <li key={tool.id}>
              <Button
                variant="quiet"
                icon={tool.icon}
                className="w-full justify-start gap-3 px-3 text-left font-medium"
                onPress={() => {
                  onClose();
                  sendFilesTo(tool.id, files);
                }}
              >
                {localized(tool.title)}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
