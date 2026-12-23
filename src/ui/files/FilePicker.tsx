import { Plus } from "lucide-react";
import { useId, useState } from "react";

import { useStrings } from "../uiContext";
import { DropOverlay } from "./DropOverlay";
import { FileButton } from "./FileButton";
import { sortFiles, type FileRejection, type FileRules } from "./fileRules";
import { useFileIntake } from "./useFileIntake";

export interface FilePickerProps extends FileRules {
  /** Accepted types and limits, shown before a file is chosen. */
  limits?: string;
  onFiles: (files: File[]) => void;
  /** Says what is wrong with one file and what to do. */
  describeRejection: (rejection: FileRejection) => string;
  /** After the first file: only an "Add files" button. The window still takes drops. */
  isCollapsed?: boolean;
  /** Replaces the text of the buttons, for example "Choose images". */
  labels?: { choose: string; add: string };
  isDisabled?: boolean;
  /** Another button on the screen is the main action. */
  isSecondary?: boolean;
}

export function FilePicker({
  limits,
  onFiles,
  describeRejection,
  isCollapsed,
  labels,
  isDisabled,
  isSecondary,
  ...rules
}: FilePickerProps) {
  const strings = useStrings();
  const limitsId = useId();
  const [rejected, setRejected] = useState<FileRejection[]>([]);

  const receive = (files: File[]) => {
    const sorted = sortFiles(files, rules);
    setRejected(sorted.rejected);
    if (sorted.accepted.length > 0) onFiles(sorted.accepted);
  };
  const isOver = useFileIntake(receive, !isDisabled);

  const button = { accept: rules.accept, multiple: rules.multiple, onFiles: receive, isDisabled };
  const problems = rejected.length > 0 && (
    <ul role="alert" className="grid gap-1 text-sm text-danger">
      {rejected.map((rejection, index) => (
        <li key={index} className="min-w-0 wrap-anywhere">
          {describeRejection(rejection)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid min-w-0 gap-2">
      {isCollapsed ? (
        <FileButton {...button} icon={Plus} className="w-full md:w-auto md:justify-self-start">
          {labels?.add ?? strings.addFiles}
        </FileButton>
      ) : (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-control bg-surface p-6 text-center">
          <FileButton
            {...button}
            variant={isSecondary ? "secondary" : "primary"}
            aria-describedby={limits ? limitsId : undefined}
            className="min-h-12 px-8"
          >
            {labels?.choose ?? (rules.multiple ? strings.chooseFiles : strings.chooseFile)}
          </FileButton>
          <p className="text-text-2">{strings.orPaste}</p>
          {limits && (
            <p id={limitsId} className="text-sm text-text-2">
              {limits}
            </p>
          )}
        </div>
      )}
      {problems}
      {isOver && <DropOverlay />}
    </div>
  );
}
