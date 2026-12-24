import { useI18n } from "../../platform/i18n";
import type { RegisteredTool } from "../../platform/registry";
import { TOOL_CATEGORIES } from "../../platform/tool";
import { Button } from "../../ui/primitives/Button";
import { Dialog } from "../../ui/primitives/Dialog";
import type { WorkflowMessages } from "./runWorkflow";

export interface AddStepDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  tools: readonly RegisteredTool[];
  onAdd: (tool: string) => void;
}

export function AddStepDialog({ isOpen, onOpenChange, tools, onAdd }: AddStepDialogProps) {
  const { t, localized } = useI18n<WorkflowMessages>();
  const groups = TOOL_CATEGORIES.map((id) => ({ id, tools: tools.filter(({ category }) => category === id) })).filter(
    (group) => group.tools.length > 0,
  );
  return (
    <Dialog title={t("workflows.add-title")} isOpen={isOpen} onOpenChange={onOpenChange}>
      <p className="text-sm text-text-2">{t(groups.length > 0 ? "workflows.add-help" : "workflows.add-none")}</p>
      {groups.map((group) => (
        <section key={group.id} className="mt-4">
          <h3 className="font-semibold">{t(`core.category.${group.id}`)}</h3>
          <ul className="-mx-3 grid">
            {group.tools.map(({ id, icon, title }) => (
              <li key={id}>
                <Button
                  variant="quiet"
                  icon={icon}
                  className="w-full justify-start gap-3 px-3 text-left font-normal"
                  onPress={() => onAdd(id)}
                >
                  {localized(title)}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
