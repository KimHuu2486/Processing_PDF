import { Ellipsis } from "lucide-react";
import { Button, ToggleButton, ToggleButtonGroup } from "react-aria-components";

import { cn } from "../../lib/cn";
import { Icon, type IconComponent } from "../primitives/Icon";
import { Menu } from "../primitives/Menu";
import { useStrings } from "../uiContext";

export interface EditorTool {
  id: string;
  label: string;
  icon: IconComponent;
}

export interface EditorToolbarProps {
  tools: readonly EditorTool[];
  activeTool: string;
  onToolChange: (id: string) => void;
  /** Icon above the label, to save width. */
  isStacked?: boolean;
  /** Phones: stacked, with four tools and a menu for the rest. */
  isCompact: boolean;
}

const COMPACT_SLOTS = 5;

export function EditorToolbar({
  tools,
  activeTool,
  onToolChange,
  isStacked = false,
  isCompact,
}: EditorToolbarProps) {
  const strings = useStrings();
  const fits = !isCompact || tools.length <= COMPACT_SLOTS;
  const shown = fits ? tools : tools.slice(0, COMPACT_SLOTS - 1);
  const rest = fits ? [] : tools.slice(COMPACT_SLOTS - 1);
  const isRestActive = rest.some((tool) => tool.id === activeTool);

  const itemStyles = (isActive: boolean) =>
    cn(
      "flex min-h-11 cursor-pointer items-center justify-center rounded-md text-text transition-colors duration-120 ease-ui hover:bg-text/8",
      isCompact || isStacked ? "flex-col gap-0.5 py-1 text-xs" : "gap-2 px-3 text-base",
      isCompact && "min-w-0 flex-1",
      isStacked && !isCompact && "min-w-14 px-1.5",
      isActive && "bg-select-subtle inset-ring inset-ring-select hover:bg-select-subtle",
    );

  return (
    <div className={cn("flex min-w-0", isCompact ? "w-full" : "overflow-x-auto p-1")}>
      <ToggleButtonGroup
        aria-label={strings.editor.tools}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[activeTool]}
        onSelectionChange={(keys) => {
          const next = [...keys][0];
          if (next !== undefined) onToolChange(String(next));
        }}
        className={cn("flex min-w-0 gap-1", isCompact && "flex-4")}
      >
        {shown.map((tool) => (
          <ToggleButton key={tool.id} id={tool.id} className={itemStyles(tool.id === activeTool)}>
            <Icon icon={tool.icon} className={tool.id === activeTool ? "text-select" : undefined} />
            <span className="max-w-full truncate">{tool.label}</span>
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {rest.length > 0 && (
        <Menu
          title={strings.editor.tools}
          sections={[
            {
              id: "rest",
              items: rest.map((tool) => ({ ...tool, onAction: () => onToolChange(tool.id) })),
            },
          ]}
          trigger={
            <Button aria-label={strings.more} className={cn(itemStyles(isRestActive), "ml-1")}>
              <Icon icon={Ellipsis} className={isRestActive ? "text-select" : undefined} />
            </Button>
          }
        />
      )}
    </div>
  );
}
