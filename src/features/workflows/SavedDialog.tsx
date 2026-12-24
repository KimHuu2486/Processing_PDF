import { Download, FileUp, Plus, X } from "lucide-react";
import { useState } from "react";

import { sanitizeFileName } from "../../pdf/naming";
import { useI18n } from "../../platform/i18n";
import { FileButton } from "../../ui/files/FileButton";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import { IconButton } from "../../ui/primitives/IconButton";
import { StatusLine, type StatusLineProps } from "../../ui/primitives/StatusLine";
import type { WorkflowMessages } from "./runWorkflow";
import { addWorkflows, removeWorkflow, useSavedWorkflows } from "./savedWorkflows";
import { EMPTY, toolOf, type Workflow } from "./workflow";
import { plain, readWorkflowFile, writeEnvelope } from "./workflowFile";

function download(name: string, workflows: readonly Workflow[]) {
  const url = URL.createObjectURL(new Blob([writeEnvelope(workflows.map(plain), 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFileName(name, "workflows.json", ".json");
  link.click();
  // Some browsers read the address only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface SavedDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onOpen: (workflow: Workflow) => void;
}

/** The workflows kept in this browser: open, delete, export and import. */
export function SavedDialog({ isOpen, onOpenChange, onOpen }: SavedDialogProps) {
  const { t, localized } = useI18n<WorkflowMessages>();
  const { workflows, unreadable, isLocked } = useSavedWorkflows();
  const [status, setStatus] = useState<StatusLineProps | null>(null);

  function close(next: boolean) {
    setStatus(null);
    onOpenChange(next);
  }

  function open(workflow: Workflow) {
    onOpen(workflow);
    close(false);
  }

  function remove(workflow: Workflow & { id: string }) {
    if (!removeWorkflow(workflow.id)) {
      setStatus({ tone: "error", text: t("workflows.import.failed") });
      return;
    }
    setStatus({
      text: t("workflows.deleted", { name: workflow.name }),
      action: {
        label: t("workflows.undo-delete"),
        onAction: () => {
          addWorkflows([workflow]);
          setStatus(null);
        },
      },
    });
  }

  async function read(file: File) {
    const found = await readWorkflowFile(file);
    if (typeof found === "string") {
      setStatus({ tone: "error", text: t(`workflows.import.${found}`) });
    } else if (addWorkflows(found)) {
      setStatus({ tone: "success", text: t("workflows.imported", { count: found.length }) });
    } else {
      setStatus({ tone: "error", text: t("workflows.import.failed") });
    }
  }

  return (
    <Dialog title={t("workflows.list")} isOpen={isOpen} onOpenChange={close}>
      <div className="grid gap-4">
        <p className="text-sm text-text-2">{t("workflows.list-help")}</p>
        {isLocked && <StatusLine tone="warning" text={t("workflows.locked")} />}
        {unreadable.length > 0 && (
          <StatusLine tone="warning" text={t("workflows.unreadable", { count: unreadable.length })} />
        )}
        {workflows.length === 0 ? (
          !isLocked && <p>{t("workflows.list-empty")}</p>
        ) : (
          <ul className="min-w-0 rounded-md border border-border">
            {workflows.map((workflow) => (
              <li key={workflow.id} className="flex min-w-0 items-center border-b border-border pr-1 last:border-b-0">
                <button
                  type="button"
                  onClick={() => open(workflow)}
                  className="grid min-h-13 min-w-0 flex-1 cursor-pointer rounded-md px-3 py-1.5 text-left hover:bg-text/8"
                >
                  <span className="font-medium wrap-anywhere">{workflow.name}</span>
                  <span className="text-sm text-text-2">
                    {t("workflows.count", {
                      count: workflow.steps.length,
                      steps: workflow.steps.map(({ tool }) => localized(toolOf(tool).title)).join(", "),
                    })}
                  </span>
                </button>
                <IconButton
                  label={t("workflows.export-one", { name: workflow.name })}
                  icon={Download}
                  onPress={() => download(workflow.name, [workflow])}
                />
                <IconButton
                  label={t("workflows.delete-saved", { name: workflow.name })}
                  icon={X}
                  onPress={() => remove(workflow)}
                />
              </li>
            ))}
          </ul>
        )}
        {status && <StatusLine {...status} />}
        <div className="flex flex-wrap gap-2">
          <Button icon={Plus} onPress={() => open(EMPTY)}>
            {t("workflows.new")}
          </Button>
          {!isLocked && (
            <FileButton icon={FileUp} accept={["application/json", ".json"]} onFiles={([file]) => void read(file)}>
              {t("workflows.import")}
            </FileButton>
          )}
          {workflows.length > 1 && (
            <Button icon={Download} onPress={() => download(t("workflows.export-name"), workflows)}>
              {t("workflows.export")}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
