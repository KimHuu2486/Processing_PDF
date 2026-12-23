import { ArrowLeft, Ellipsis, Redo2, Star, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, type ReactNode } from "react";

import { cn } from "../../lib/cn";
import { FileName } from "../files/FileName";
import { isTyping } from "../lib/isTyping";
import { IconButton } from "../primitives/IconButton";
import { Menu, type MenuSectionData } from "../primitives/Menu";
import { useStrings } from "../uiContext";

export interface ToolHistory {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export interface ToolHeaderProps {
  title: string;
  /** `bar` is the fixed header of grid and editor screens. `hero` is an empty simple tool. */
  look?: "bar" | "page" | "hero";
  documentName?: string;
  pin?: { isPinned: boolean; onChange: (isPinned: boolean) => void };
  history?: ToolHistory;
  menu?: readonly MenuSectionData[];
  /** The main action, on screens that keep it in the header. */
  action?: ReactNode;
  backHref?: string;
}

export function ToolHeader({
  title,
  look = "bar",
  documentName,
  pin,
  history,
  menu,
  action,
  backHref = "#/",
}: ToolHeaderProps) {
  const strings = useStrings();
  const isBar = look === "bar";

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const isUndoKey = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "z";
    if (!history || !isUndoKey || isTyping(event.target)) return;
    event.preventDefault();
    if (event.shiftKey && history.canRedo) history.onRedo();
    if (!event.shiftKey && history.canUndo) history.onUndo();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  return (
    <header
      className={cn(
        "flex min-w-0 items-center md:gap-1",
        isBar
          ? "min-h-14 shrink-0 border-b border-border bg-surface pt-[env(safe-area-inset-top)] pr-2 pl-1 md:px-4"
          : "-ml-3",
      )}
    >
      <IconButton label={strings.back} icon={ArrowLeft} href={backHref} />
      <div className={cn("flex min-w-0 flex-1 items-baseline gap-3", isBar && "py-3")}>
        <h1
          className={cn(
            "min-w-0 font-semibold",
            isBar ? "truncate text-lg" : "text-xl text-balance",
            look === "hero" && "md:text-2xl",
          )}
        >
          {title}
        </h1>
        {documentName && (
          <FileName name={documentName} className="hidden max-w-96 text-text-2 lg:flex" />
        )}
      </div>
      <div className="flex shrink-0 items-center">
        {history && (
          <>
            <IconButton
              label={strings.undo}
              icon={Undo2}
              isDisabled={!history.canUndo}
              onPress={history.onUndo}
            />
            <IconButton
              label={strings.redo}
              icon={Redo2}
              isDisabled={!history.canRedo}
              onPress={history.onRedo}
            />
          </>
        )}
        {pin && (
          <IconButton
            label={pin.isPinned ? strings.unpin : strings.pin}
            icon={Star}
            iconClassName={pin.isPinned ? "fill-current text-text" : undefined}
            onPress={() => pin.onChange(!pin.isPinned)}
          />
        )}
        {menu && (
          <Menu
            title={strings.more}
            sections={menu}
            trigger={<IconButton label={strings.more} icon={Ellipsis} />}
          />
        )}
      </div>
      {action && <div className="shrink-0 pl-1">{action}</div>}
    </header>
  );
}
