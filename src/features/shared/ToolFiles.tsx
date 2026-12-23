import { useEffect, useEffectEvent } from "react";

import { takeFiles } from "../../app/openFiles";
import { useI18n } from "../../platform/i18n";
import type { ToolManifest } from "../../platform/tool";
import { FilePicker } from "../../ui/files/FilePicker";
import type { FileRejection } from "../../ui/files/fileRules";
import { AdmissionStatus } from "./AdmissionStatus";
import { CaughtDrops } from "./CaughtDrops";
import type { FileAdmissionState } from "./useFileAdmission";
import { useMainFocus } from "./useMainFocus";

export interface ToolFilesProps {
  tool: Pick<ToolManifest, "id" | "accept" | "multiple">;
  admission: FileAdmissionState;
  onFiles: (files: File[]) => void;
  hasFiles: boolean;
  /** A job is running. */
  isDisabled?: boolean;
  /** Another button on the screen is the main action. */
  isSecondary?: boolean;
  /** What the tool opens, for example "TXT or Markdown files". Needed unless it is PDF or JPG and PNG. */
  types?: string;
}

/**
 * File picker of a tool with everything that can happen while files are read. Also takes the
 * files that the homepage or another tool sent here. A tool for one file only shows the picker
 * until it has that file.
 */
export function ToolFiles({
  tool,
  admission,
  onFiles,
  hasFiles,
  isDisabled = false,
  isSecondary,
  types,
}: ToolFilesProps) {
  const { t } = useI18n();
  const isForImages = tool.accept.includes("image/png");

  const receive = useEffectEvent(onFiles);
  useEffect(() => {
    // Waits for effects that run twice in development; the first reading would be cancelled.
    const timer = setTimeout(() => {
      const files = takeFiles(tool.id);
      if (files) receive([...files]);
    });
    return () => clearTimeout(timer);
  }, [tool.id]);

  useMainFocus(hasFiles);

  const describeRejection = ({ file: { name }, reason }: FileRejection) => {
    if (reason === "count") return t("core.input.one-file-only", { name });
    if (types) return t("core.input.wrong-type-named", { name, types });
    return t(isForImages ? "core.input.not-image-named" : "core.input.not-pdf-named", { name });
  };

  return (
    <div className="grid min-w-0 gap-2">
      {hasFiles && !tool.multiple ? (
        <CaughtDrops />
      ) : (
        <FilePicker
          accept={tool.accept}
          multiple={tool.multiple}
          limits={types ?? t(isForImages ? "core.input.image-limits" : "core.input.pdf-limits")}
          labels={
            isForImages
              ? { choose: t("core.input.choose-image"), add: t("core.input.add-image") }
              : undefined
          }
          isCollapsed={hasFiles}
          isSecondary={isSecondary}
          isDisabled={isDisabled || admission.isBusy}
          describeRejection={describeRejection}
          onFiles={onFiles}
        />
      )}
      <AdmissionStatus admission={admission} />
    </div>
  );
}
