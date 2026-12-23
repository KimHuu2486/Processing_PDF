import { cn } from "../../lib/cn";
import { Icon } from "../primitives/Icon";
import { toolHref, type ToolItem } from "../tools";

export interface ToolRowProps {
  tool: ToolItem;
  /** `wide` hides the description below 768. */
  description?: "always" | "wide";
  /** Makes the row an option of a search list. Focus then stays in the search field. */
  option?: { id: string; isActive: boolean };
  onOpen?: () => void;
}

export function ToolRow({ tool, description = "wide", option, onOpen }: ToolRowProps) {
  return (
    <a
      href={toolHref(tool.id)}
      onClick={onOpen}
      {...(option && {
        id: option.id,
        role: "option",
        "aria-selected": option.isActive,
        tabIndex: -1,
      })}
      className={cn(
        "flex min-h-12 min-w-0 scroll-my-32 gap-3 rounded-md px-3 py-3 text-text no-underline transition-colors duration-120 ease-ui hover:bg-text/8",
        option?.isActive && "bg-select-subtle inset-ring inset-ring-select hover:bg-select-subtle",
      )}
    >
      <Icon icon={tool.icon} className="mt-0.5" />
      <span className="min-w-0">
        <span className="block font-medium">{tool.title}</span>
        <span
          className={cn("text-sm text-text-2", description === "wide" ? "hidden md:block" : "block")}
        >
          {tool.description}
        </span>
      </span>
    </a>
  );
}
