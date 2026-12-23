import { Button, Toolbar } from "react-aria-components";

import { cn } from "../../lib/cn";
import { Icon, type IconComponent } from "../primitives/Icon";
import { useStrings } from "../uiContext";

export interface SelectionAction {
  id: string;
  label: string;
  icon?: IconComponent;
  tone?: "default" | "danger";
  isDisabled?: boolean;
  onAction: () => void;
}

export interface SelectionBarProps {
  actions: readonly SelectionAction[];
  /** `vertical` lists the actions in the side panel. */
  orientation?: "horizontal" | "vertical";
}

/** Fixed height, so the grid does not jump when the selection starts or ends. */
export function SelectionBar({ actions, orientation = "horizontal" }: SelectionBarProps) {
  const strings = useStrings();
  const isVertical = orientation === "vertical";
  return (
    <Toolbar
      aria-label={strings.pages.actions}
      orientation={orientation}
      className={cn("flex min-w-0", isVertical ? "-mx-3 flex-col" : "h-14 justify-between md:gap-1")}
    >
      {actions.map((action) => (
        <Button
          key={action.id}
          isDisabled={action.isDisabled}
          onPress={action.onAction}
          className={cn(
            "flex min-h-11 min-w-11 cursor-pointer items-center rounded-md text-text transition-colors duration-120 ease-ui hover:bg-text/8 disabled:cursor-default disabled:opacity-40",
            isVertical
              ? "gap-3 px-3 text-left text-base"
              : "flex-col justify-center gap-0.5 px-1 text-xs whitespace-nowrap md:flex-row md:gap-2 md:px-3 md:text-base",
            action.tone === "danger" && "text-danger",
          )}
        >
          {action.icon && (
            <Icon icon={action.icon} className={action.tone === "danger" ? "text-danger" : undefined} />
          )}
          {action.label}
        </Button>
      ))}
    </Toolbar>
  );
}
